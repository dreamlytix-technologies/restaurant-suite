import type { Request } from 'express';
import { AuditLog } from '../models';
import { logger } from '../utils/logger';

export interface AuditEntry {
  action: string; // e.g. reservation.cancel, order.discount, staff.reset_password
  entity: string;
  entityId?: string;
  meta?: Record<string, unknown>;
  restaurantId?: string;
}

/** Fire-and-forget: an audit write failure is logged but never breaks the user's action. */
export function audit(req: Request | null, entry: AuditEntry) {
  const doc = {
    ...entry,
    restaurantId: entry.restaurantId ?? req?.user?.restaurantId,
    actorId: req?.user?.id,
    actorRole: req?.user?.role,
    ip: req?.ip,
  };
  AuditLog.create(doc).catch((err) => logger.error({ err, entry }, 'audit log write failed'));
}
