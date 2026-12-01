import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import type { Role } from '@restaurant-os/shared';
import { env } from '../config/env';
import { invalidateSessionCache, signAccessToken, type AuthUser } from '../middleware/auth';
import { RefreshToken, User, type UserT } from '../models';
import { AppError, unauthorized } from '../utils/errors';

const BCRYPT_COST = 12;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
// compared against when the e-mail is unknown, so response time does not reveal which accounts exist
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-placeholder', BCRYPT_COST);

export const hashPassword = (plain: string) => bcrypt.hash(plain, BCRYPT_COST);
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export function toAuthUser(u: Pick<UserT, '_id' | 'restaurantId' | 'role' | 'name' | 'tokenVersion'>): AuthUser {
  return { id: u._id.toString(), restaurantId: u.restaurantId.toString(), role: u.role as Role, name: u.name, tokenVersion: u.tokenVersion ?? 0 };
}

export function publicUser(u: UserT) {
  return {
    id: u._id.toString(),
    restaurantId: u.restaurantId.toString(),
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt?.toISOString(),
  };
}

async function issueRefreshToken(userId: Types.ObjectId, family: string, meta: { deviceName?: string; ip?: string }) {
  const token = randomBytes(48).toString('base64url');
  await RefreshToken.create({
    userId,
    tokenHash: sha256(token),
    family,
    deviceName: meta.deviceName,
    ip: meta.ip,
    expiresAt: new Date(Date.now() + env().REFRESH_TOKEN_TTL_DAYS * 86_400_000),
  });
  return token;
}

export async function sessionFor(user: UserT, family: string, meta: { deviceName?: string; ip?: string }) {
  const authUser = toAuthUser(user);
  return {
    accessToken: signAccessToken(authUser),
    refreshToken: await issueRefreshToken(user._id, family, meta),
    tokenType: 'Bearer' as const,
    expiresIn: env().JWT_ACCESS_TTL,
    user: publicUser(user),
  };
}

export async function login(email: string, password: string, meta: { deviceName?: string; ip?: string }) {
  const user = await User.findOne({ email }).select('+passwordHash').lean<UserT>();
  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw unauthorized('Incorrect email or password');
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError(423, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in a few minutes or ask a manager.');
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const failed = (user.failedLoginCount ?? 0) + 1;
    await User.updateOne(
      { _id: user._id },
      failed >= MAX_FAILED_LOGINS
        ? { $set: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } }
        : { $set: { failedLoginCount: failed } },
    );
    throw unauthorized('Incorrect email or password');
  }
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled. Contact your manager.');
  await User.updateOne({ _id: user._id }, { $set: { failedLoginCount: 0, lastLoginAt: new Date() }, $unset: { lockedUntil: 1 } });
  return sessionFor(user, randomUUID(), meta);
}

/** Rotating refresh tokens. Presenting an already-rotated token revokes the whole chain (stolen-token defence). */
export async function refresh(token: string, meta: { ip?: string }) {
  const stored = await RefreshToken.findOne({ tokenHash: sha256(token) }).lean();
  if (!stored) throw unauthorized('Session expired. Please sign in again.');
  if (stored.revokedAt) {
    await RefreshToken.updateMany({ family: stored.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
    throw unauthorized('Session expired. Please sign in again.');
  }
  if (stored.expiresAt < new Date()) throw unauthorized('Session expired. Please sign in again.');
  const user = await User.findById(stored.userId).lean<UserT>();
  if (!user || !user.isActive) throw unauthorized('Account unavailable');

  const next = await sessionFor(user, stored.family, { deviceName: stored.deviceName ?? undefined, ip: meta.ip });
  const rotated = await RefreshToken.updateOne(
    { _id: stored._id, revokedAt: null },
    { $set: { revokedAt: new Date(), replacedBy: sha256(next.refreshToken) } },
  );
  if (rotated.modifiedCount === 0) {
    // lost a race with a parallel refresh of the same token: treat like reuse
    await RefreshToken.updateMany({ family: stored.family }, { $set: { revokedAt: new Date() } });
    throw unauthorized('Session expired. Please sign in again.');
  }
  return next;
}

export async function logout(token: string) {
  await RefreshToken.updateOne({ tokenHash: sha256(token), revokedAt: null }, { $set: { revokedAt: new Date() } });
}

/** Revokes every session of a user (password change / reset / disable). */
export async function revokeAllSessions(userId: string | Types.ObjectId) {
  await Promise.all([
    RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } }),
  ]);
  invalidateSessionCache(userId.toString());
}

export async function changePassword(userId: string, current: string, next: string) {
  const user = await User.findById(userId).select('+passwordHash').lean<UserT>();
  if (!user || !(await bcrypt.compare(current, user.passwordHash))) throw unauthorized('Current password is incorrect');
  await User.updateOne({ _id: userId }, { $set: { passwordHash: await hashPassword(next), mustChangePassword: false } });
  await revokeAllSessions(userId);
}
