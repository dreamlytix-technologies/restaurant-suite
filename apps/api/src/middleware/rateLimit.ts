import rateLimit from 'express-rate-limit';

const json = (message: string) => ({ error: { code: 'RATE_LIMITED', message } });
const base = { standardHeaders: 'draft-7', legacyHeaders: false } as const;

export const globalLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 300, message: json('Too many requests. Please slow down.') });

/** Brute-force protection for sign-in (per IP). Account lockout adds a per-user layer. */
export const loginLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60_000,
  limit: 20,
  message: json('Too many sign-in attempts. Try again in a few minutes.'),
});

/** Sign-in code requests (per IP): each one may send an SMS, so keep this tight. */
export const otpRequestLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60_000,
  limit: 10,
  message: json('Too many code requests. Try again in a few minutes.'),
});

/** Public booking / contact endpoints. */
export const publicWriteLimiter = rateLimit({
  ...base,
  windowMs: 10 * 60_000,
  limit: 15,
  message: json('Too many submissions. Please try again shortly.'),
});
