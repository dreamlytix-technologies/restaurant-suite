import { Router } from 'express';
import { z } from 'zod';
import { loginSchema, otpRequestSchema, otpVerifySchema, passwordPolicy } from '@restaurant-os/shared';
import { authUser, requireAuth } from '../middleware/auth';
import { loginLimiter, otpRequestLimiter } from '../middleware/rateLimit';
import { User, type UserT } from '../models';
import { audit } from '../services/audit';
import { changePassword, login, logout, publicUser, refresh } from '../services/auth';
import { requestOtp, verifyOtp } from '../services/otp';
import { notFound } from '../utils/errors';
import { parse } from '../utils/validate';

export const authRouter = Router();
const tokenBody = z.object({ refreshToken: z.string().min(20).max(200) });

authRouter.post('/login', loginLimiter, async (req, res) => {
  const input = parse(loginSchema, req.body);
  try {
    const session = await login(input.email, input.password, { deviceName: input.deviceName, ip: req.ip });
    audit(null, { action: 'auth.login', entity: 'user', entityId: session.user.id, restaurantId: session.user.restaurantId, meta: { ip: req.ip } });
    res.json(session);
  } catch (err) {
    audit(null, { action: 'auth.login_failed', entity: 'user', meta: { email: input.email, ip: req.ip } });
    throw err;
  }
});

/** Staff sign-in, step 1: text a one-time code to the mobile number on the staff profile. */
authRouter.post('/otp/request', otpRequestLimiter, async (req, res) => {
  const { phone } = parse(otpRequestSchema, req.body);
  try {
    res.json(await requestOtp(phone));
  } catch (err) {
    audit(null, { action: 'auth.otp_request_failed', entity: 'user', meta: { phone: phone.slice(-4), ip: req.ip } });
    throw err;
  }
});

/** Staff sign-in, step 2: exchange the code for access + refresh tokens. */
authRouter.post('/otp/verify', loginLimiter, async (req, res) => {
  const input = parse(otpVerifySchema, req.body);
  try {
    const session = await verifyOtp(input.phone, input.code, { deviceName: input.deviceName, ip: req.ip });
    audit(null, { action: 'auth.login', entity: 'user', entityId: session.user.id, restaurantId: session.user.restaurantId, meta: { ip: req.ip, method: 'otp' } });
    res.json(session);
  } catch (err) {
    audit(null, { action: 'auth.login_failed', entity: 'user', meta: { phone: input.phone.slice(-4), ip: req.ip, method: 'otp' } });
    throw err;
  }
});

authRouter.post('/refresh', loginLimiter, async (req, res) => {
  const { refreshToken } = parse(tokenBody, req.body);
  res.json(await refresh(refreshToken, { ip: req.ip }));
});

authRouter.post('/logout', async (req, res) => {
  const { refreshToken } = parse(tokenBody, req.body);
  await logout(refreshToken);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(authUser(req).id).lean<UserT>();
  if (!user) throw notFound('User');
  res.json(publicUser(user));
});

authRouter.post('/change-password', requireAuth, async (req, res) => {
  const body = parse(z.object({ currentPassword: z.string().min(1), newPassword: passwordPolicy }), req.body);
  await changePassword(authUser(req).id, body.currentPassword, body.newPassword);
  audit(req, { action: 'auth.change_password', entity: 'user', entityId: authUser(req).id });
  res.status(204).end();
});

/** Android registers its FCM token here for push notifications. */
authRouter.post('/push-token', requireAuth, async (req, res) => {
  const body = parse(z.object({ token: z.string().min(10).max(4096), platform: z.enum(['android', 'ios', 'web']) }), req.body);
  const id = authUser(req).id;
  await User.updateOne({ _id: id }, { $pull: { pushTokens: { token: body.token } } });
  await User.updateOne(
    { _id: id },
    { $push: { pushTokens: { $each: [{ ...body, updatedAt: new Date() }], $slice: -5 } } },
  );
  res.status(204).end();
});
