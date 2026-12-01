import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { OtpChallenge, User, type UserT } from '../models';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';
import { sessionFor } from './auth';
import { sendSms } from './notifications';

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_RESEND_MS = 30_000;
export const OTP_MAX_TRIES = 5;

/** Keyed hash: a leaked database row cannot be brute-forced offline without the server secret. */
const hashCode = (phone: string, code: string) => createHmac('sha256', env().JWT_ACCESS_SECRET).update(`otp:${phone}:${code}`).digest('hex');

const mask = (phone: string) => `${phone.slice(0, 3)} ••••• ${phone.slice(-5)}`;

/**
 * Step 1 of staff sign-in. Sends a 6-digit code by SMS.
 * Without an SMS provider (Twilio env vars) the code is returned as `devCode` — only outside production.
 */
export async function requestOtp(phone: string) {
  const user = await User.findOne({ phone }).lean<UserT>();
  if (!user) throw new AppError(404, 'NO_ACCOUNT', 'No staff account uses this number.');
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account is switched off. Ask a manager to turn it on.');

  const now = Date.now();
  const existing = await OtpChallenge.findOne({ phone }).lean();
  if (existing && existing.resendAt.getTime() > now && existing.expiresAt.getTime() > now) {
    const wait = Math.ceil((existing.resendAt.getTime() - now) / 1000);
    throw new AppError(429, 'OTP_COOLDOWN', `Wait ${wait}s before asking for a new code.`, { retryAfter: wait });
  }

  const code = String(randomInt(100_000, 1_000_000));
  const expiresAt = new Date(now + OTP_TTL_MS);
  const resendAt = new Date(now + OTP_RESEND_MS);
  await OtpChallenge.findOneAndUpdate(
    { phone },
    { $set: { phone, userId: user._id, codeHash: hashCode(phone, code), tries: 0, expiresAt, resendAt } },
    { upsert: true },
  );

  const sent = await sendSms(phone, `${code} is your Ember OS sign-in code. It expires in 5 minutes. Do not share it.`);
  let devCode: string | undefined;
  if (sent === 'skipped') {
    if (env().NODE_ENV === 'production') {
      await OtpChallenge.deleteOne({ phone });
      throw new AppError(503, 'SMS_UNAVAILABLE', 'Sign-in codes cannot be sent right now. Try again shortly.');
    }
    devCode = code;
    logger.warn({ phone: mask(phone) }, 'SMS not configured: returning OTP to the client (development only)');
  }

  return {
    sentTo: mask(phone),
    name: user.name.split(' ')[0],
    expiresAt: expiresAt.toISOString(),
    resendAt: resendAt.toISOString(),
    ...(devCode ? { devCode } : {}),
  };
}

/** Step 2: check the code and open a session. */
export async function verifyOtp(phone: string, code: string, meta: { deviceName?: string; ip?: string }) {
  const c = await OtpChallenge.findOne({ phone }).lean();
  if (!c || c.expiresAt.getTime() < Date.now()) throw new AppError(400, 'OTP_EXPIRED', 'This code has expired. Send a new one.');
  if (c.tries >= OTP_MAX_TRIES) throw new AppError(429, 'OTP_LOCKED', 'Too many wrong codes. Send a new one.');

  const a = Buffer.from(hashCode(phone, code), 'hex');
  const b = Buffer.from(c.codeHash, 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    // atomic increment so parallel guesses cannot exceed the limit
    const after = await OtpChallenge.findOneAndUpdate({ _id: c._id }, { $inc: { tries: 1 } }, { new: true }).lean();
    const left = Math.max(0, OTP_MAX_TRIES - (after?.tries ?? OTP_MAX_TRIES));
    throw left
      ? new AppError(400, 'OTP_INVALID', `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`, { triesLeft: left })
      : new AppError(429, 'OTP_LOCKED', 'Too many wrong codes. Send a new one.');
  }

  // single use: only the request that deletes the challenge may sign in
  const consumed = await OtpChallenge.deleteOne({ _id: c._id });
  if (consumed.deletedCount === 0) throw new AppError(400, 'OTP_EXPIRED', 'This code has already been used. Send a new one.');

  const user = await User.findById(c.userId).lean<UserT>();
  if (!user) throw new AppError(404, 'NO_ACCOUNT', 'No staff account uses this number.');
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account is switched off. Ask a manager to turn it on.');
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date(), failedLoginCount: 0 }, $unset: { lockedUntil: 1 } });
  return sessionFor(user, randomUUID(), meta);
}
