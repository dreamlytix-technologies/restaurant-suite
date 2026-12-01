import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { hasPermission, type Permission, type Role } from '@restaurant-os/shared';
import { env } from '../config/env';
import { User } from '../models';
import { forbidden, unauthorized } from '../utils/errors';

export interface AuthUser {
  id: string;
  restaurantId: string;
  role: Role;
  name: string;
  tokenVersion: number;
}

interface AccessClaims {
  sub: string;
  rid: string;
  role: Role;
  name: string;
  tv: number;
  typ: 'access';
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

const JWT_OPTS = { issuer: 'restaurant-os', audience: 'restaurant-os-staff' } as const;

export function signAccessToken(u: AuthUser): string {
  const claims: AccessClaims = { sub: u.id, rid: u.restaurantId, role: u.role, name: u.name, tv: u.tokenVersion, typ: 'access' };
  return jwt.sign(claims, env().JWT_ACCESS_SECRET, {
    ...JWT_OPTS,
    expiresIn: env().JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): AuthUser {
  try {
    const c = jwt.verify(token, env().JWT_ACCESS_SECRET, { ...JWT_OPTS, algorithms: ['HS256'] }) as AccessClaims;
    if (c.typ !== 'access') throw new Error('wrong token type');
    return { id: c.sub, restaurantId: c.rid, role: c.role, name: c.name, tokenVersion: c.tv };
  } catch {
    throw unauthorized('Session expired or invalid. Please sign in again.');
  }
}

/** Staff-only routes. Customers are never issued tokens, so nothing internal is reachable from the website. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized());
  try {
    const user = verifyAccessToken(header.slice(7));
    if (!(await isSessionValid(user))) throw unauthorized('Your session was ended. Please sign in again.');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Access tokens are short-lived JWTs; this check additionally rejects disabled users and revoked sessions
// (password reset bumps tokenVersion). Cached briefly per user to keep it off the hot path.
const sessionCache = new Map<string, { ok: boolean; tv: number; at: number }>();
const SESSION_CACHE_MS = 30_000;

export function invalidateSessionCache(userId: string) {
  sessionCache.delete(userId);
}

export async function isSessionValid(u: AuthUser): Promise<boolean> {
  const hit = sessionCache.get(u.id);
  if (hit && Date.now() - hit.at < SESSION_CACHE_MS) return hit.ok && hit.tv === u.tokenVersion;
  const user = await User.findById(u.id).select({ isActive: 1, tokenVersion: 1 }).lean();
  const entry = { ok: !!user?.isActive, tv: user?.tokenVersion ?? -1, at: Date.now() };
  sessionCache.set(u.id, entry);
  if (sessionCache.size > 5000) sessionCache.delete(sessionCache.keys().next().value!);
  return entry.ok && entry.tv === u.tokenVersion;
}

export function requirePermission(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    const ok = permissions.every((p) => hasPermission(req.user!.role, p));
    next(ok ? undefined : forbidden());
  };
}

export function authUser(req: Request): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}
