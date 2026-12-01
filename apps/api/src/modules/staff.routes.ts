import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { MANAGEABLE_ROLES, ROLES, objectId, passwordPolicy, type Role } from '@restaurant-os/shared';
import { authUser, requirePermission } from '../middleware/auth';
import { User, type UserT } from '../models';
import { audit } from '../services/audit';
import { hashPassword, publicUser, revokeAllSessions } from '../services/auth';
import { conflict, forbidden, notFound } from '../utils/errors';
import { parse } from '../utils/validate';
import { param } from './context';

export const staffRouter = Router();

function assertCanManage(actorRole: Role, targetRole: Role) {
  if (!MANAGEABLE_ROLES[actorRole].includes(targetRole)) throw forbidden(`You cannot manage ${targetRole} accounts`);
}

async function loadTarget(restaurantId: string, id: string) {
  const u = await User.findOne({ _id: parse(objectId, id), restaurantId }).lean<UserT>();
  if (!u) throw notFound('Staff member');
  return u;
}

/** Temporary password shown once to the manager; the user must change it at first sign-in. */
const tempPassword = () => `${randomBytes(9).toString('base64url')}A1`;

staffRouter.get('/', requirePermission('staff:read'), async (req, res) => {
  const users = await User.find({ restaurantId: authUser(req).restaurantId }).sort({ role: 1, name: 1 }).lean<UserT[]>();
  res.json({ items: users.map(publicUser) });
});

staffRouter.post('/', requirePermission('staff:manage'), async (req, res) => {
  const actor = authUser(req);
  const body = parse(
    z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().toLowerCase().email(),
      phone: z.string().trim().max(20).optional(),
      role: z.enum(ROLES),
      password: passwordPolicy.optional(),
    }),
    req.body,
  );
  assertCanManage(actor.role, body.role);
  if (await User.exists({ email: body.email })) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
  const password = body.password ?? tempPassword();
  const user = await User.create({
    restaurantId: actor.restaurantId,
    name: body.name,
    email: body.email,
    phone: body.phone,
    role: body.role,
    passwordHash: await hashPassword(password),
    mustChangePassword: true,
  });
  audit(req, { action: 'staff.create', entity: 'user', entityId: user._id.toString(), meta: { role: body.role } });
  res.status(201).json({ user: publicUser(user.toObject() as UserT), temporaryPassword: body.password ? undefined : password });
});

staffRouter.patch('/:id', requirePermission('staff:manage'), async (req, res) => {
  const actor = authUser(req);
  const target = await loadTarget(actor.restaurantId, param(req, 'id'));
  const body = parse(
    z.object({
      name: z.string().trim().min(2).max(80).optional(),
      phone: z.string().trim().max(20).optional(),
      role: z.enum(ROLES).optional(),
      isActive: z.boolean().optional(),
    }),
    req.body,
  );
  assertCanManage(actor.role, target.role as Role);
  if (body.role) assertCanManage(actor.role, body.role);
  if (target._id.toString() === actor.id && (body.isActive === false || body.role)) {
    throw forbidden('You cannot disable or change the role of your own account');
  }
  const updated = await User.findByIdAndUpdate(target._id, { $set: body }, { new: true }).lean<UserT>();
  if (body.isActive === false || body.role) await revokeAllSessions(target._id);
  audit(req, { action: body.isActive === false ? 'staff.disable' : 'staff.update', entity: 'user', entityId: target._id.toString(), meta: body });
  res.json(publicUser(updated!));
});

staffRouter.post('/:id/reset-password', requirePermission('staff:manage'), async (req, res) => {
  const actor = authUser(req);
  const target = await loadTarget(actor.restaurantId, param(req, 'id'));
  assertCanManage(actor.role, target.role as Role);
  const password = tempPassword();
  await User.updateOne(
    { _id: target._id },
    { $set: { passwordHash: await hashPassword(password), mustChangePassword: true, failedLoginCount: 0 }, $unset: { lockedUntil: 1 } },
  );
  await revokeAllSessions(target._id);
  audit(req, { action: 'staff.reset_password', entity: 'user', entityId: target._id.toString() });
  res.json({ temporaryPassword: password });
});
