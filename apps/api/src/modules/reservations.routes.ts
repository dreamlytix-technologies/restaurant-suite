import { Router } from 'express';
import { z } from 'zod';
import { RESERVATION_STATUSES, availabilityQuerySchema, hhmm, isoDate, objectId, phone } from '@restaurant-os/shared';
import { authUser, requirePermission } from '../middleware/auth';
import { Reservation, Table, type ReservationT, type TableT } from '../models';
import { audit } from '../services/audit';
import { createReservation, getAvailability, serializeReservation, updateReservationStatus } from '../services/reservations';
import { seatTable } from '../services/tables';
import { badRequest, conflict, notFound } from '../utils/errors';
import { dayBounds, todayIn } from '../utils/time';
import { parse } from '../utils/validate';
import { param, staffRestaurant } from './context';

export const reservationsRouter = Router();

const listQuery = z.object({
  scope: z.enum(['today', 'upcoming', 'past', 'all']).default('today'),
  date: isoDate.optional(),
  status: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',') : []))
    .pipe(z.array(z.enum(RESERVATION_STATUSES))),
  q: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

reservationsRouter.get('/', requirePermission('reservations:read'), async (req, res) => {
  const r = await staffRestaurant(req);
  const q = parse(listQuery, req.query);
  const tz = r.timezone ?? 'Asia/Kolkata';
  const filter: Record<string, unknown> = { restaurantId: r._id };
  const now = new Date();
  if (q.date) filter.date = q.date;
  else if (q.scope === 'today') filter.date = todayIn(tz);
  else if (q.scope === 'upcoming') filter.startAt = { $gte: dayBounds(todayIn(tz), tz).end };
  else if (q.scope === 'past') filter.startAt = { $lt: dayBounds(todayIn(tz), tz).start };
  if (q.status.length) filter.status = { $in: q.status };
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ name: rx }, { phone: rx }, { code: rx }, { email: rx }];
  }
  const sort = q.scope === 'past' ? { startAt: -1 as const } : { startAt: 1 as const };
  const [items, total] = await Promise.all([
    Reservation.find(filter).sort(sort).skip((q.page - 1) * q.limit).limit(q.limit).lean<ReservationT[]>(),
    Reservation.countDocuments(filter),
  ]);
  const tables = await Table.find({ _id: { $in: items.map((i) => i.tableId) } }).select({ number: 1, location: 1 }).lean<TableT[]>();
  const byId = new Map(tables.map((t) => [t._id.toString(), t]));
  res.json({
    items: items.map((i) => serializeReservation(i, byId.get(i.tableId.toString()))),
    page: q.page,
    total,
    generatedAt: now.toISOString(),
  });
});

reservationsRouter.get('/availability', requirePermission('reservations:read'), async (req, res) => {
  const r = await staffRestaurant(req);
  const q = parse(availabilityQuerySchema, req.query);
  res.json(await getAvailability(r, q.date, q.guests));
});

reservationsRouter.get('/:id', requirePermission('reservations:read'), async (req, res) => {
  const r = await staffRestaurant(req);
  const item = await Reservation.findOne({ _id: parse(objectId, param(req, 'id')), restaurantId: r._id }).lean<ReservationT>();
  if (!item) throw notFound('Reservation');
  const table = await Table.findById(item.tableId).lean<TableT>();
  res.json({ ...serializeReservation(item, table), statusHistory: item.statusHistory });
});

/** Phone / walk-up bookings made by reception. Same conflict guarantees as the website. */
reservationsRouter.post('/', requirePermission('reservations:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(
    z.object({
      date: isoDate,
      time: hhmm,
      guests: z.number().int().min(1).max(50),
      tableId: objectId.optional(),
      name: z.string().trim().min(2).max(80),
      phone,
      email: z.string().trim().toLowerCase().email().optional(),
      specialRequests: z.string().trim().max(500).optional(),
      internalNotes: z.string().trim().max(500).optional(),
      source: z.enum(['staff', 'phone']).default('phone'),
    }),
    req.body,
  );
  const { reservation, table } = await createReservation(r, body, {
    source: body.source,
    createdBy: authUser(req).id,
    skipLeadTime: true,
  });
  audit(req, { action: 'reservation.create', entity: 'reservation', entityId: reservation._id.toString() });
  res.status(201).json(serializeReservation(reservation, table));
});

/** Status change (confirm, arrived, cancel, no-show, complete) and note edits. */
reservationsRouter.patch('/:id', requirePermission('reservations:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(
    z.object({
      status: z.enum(RESERVATION_STATUSES).optional(),
      reason: z.string().trim().max(200).optional(),
      internalNotes: z.string().trim().max(500).optional(),
      specialRequests: z.string().trim().max(500).optional(),
    }),
    req.body,
  );
  const id = parse(objectId, param(req, 'id'));
  if (body.internalNotes !== undefined || body.specialRequests !== undefined) {
    const set = Object.fromEntries(
      Object.entries({ internalNotes: body.internalNotes, specialRequests: body.specialRequests }).filter(([, v]) => v !== undefined),
    );
    const ok = await Reservation.updateOne({ _id: id, restaurantId: r._id }, { $set: set });
    if (!ok.matchedCount) throw notFound('Reservation');
  }
  let result = await Reservation.findOne({ _id: id, restaurantId: r._id }).lean<ReservationT>();
  if (!result) throw notFound('Reservation');
  if (body.status) {
    result = await updateReservationStatus(r, id, body.status, { id: authUser(req).id }, { reason: body.reason });
    audit(req, { action: `reservation.${body.status}`, entity: 'reservation', entityId: id, meta: { reason: body.reason } });
  }
  res.json(serializeReservation(result));
});

/** Guest has arrived and is shown to a table (their reserved one or another free one). */
reservationsRouter.post('/:id/seat', requirePermission('reservations:manage', 'tables:operate'), async (req, res) => {
  const r = await staffRestaurant(req);
  const id = parse(objectId, param(req, 'id'));
  const body = parse(z.object({ tableId: objectId.optional(), waiterId: objectId.optional(), guests: z.number().int().min(1).optional() }), req.body);
  const reservation = await Reservation.findOne({ _id: id, restaurantId: r._id }).lean<ReservationT>();
  if (!reservation) throw notFound('Reservation');
  const tableId = body.tableId ?? reservation.tableId.toString();
  const result = await seatTable(r, tableId, { reservationId: id, guests: body.guests ?? reservation.guests, waiterId: body.waiterId }, authUser(req).id);
  audit(req, { action: 'reservation.seat', entity: 'reservation', entityId: id, meta: { tableId } });
  res.status(201).json(result);
});

/** Hard delete is not offered: reservations are business records. DELETE cancels. */
reservationsRouter.delete('/:id', requirePermission('reservations:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const id = parse(objectId, param(req, 'id'));
  const current = await Reservation.findOne({ _id: id, restaurantId: r._id }).lean<ReservationT>();
  if (!current) throw notFound('Reservation');
  if (['seated', 'completed'].includes(current.status)) throw conflict('CANNOT_CANCEL', `A ${current.status} reservation cannot be cancelled`);
  if (current.status === 'cancelled') throw badRequest('Already cancelled');
  const updated = await updateReservationStatus(r, id, 'cancelled', { id: authUser(req).id }, { reason: 'Cancelled by staff' });
  audit(req, { action: 'reservation.cancelled', entity: 'reservation', entityId: id });
  res.json(serializeReservation(updated));
});
