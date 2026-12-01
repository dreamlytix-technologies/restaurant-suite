import { Router } from 'express';
import { z } from 'zod';
import { TABLE_STATUSES, objectId } from '@restaurant-os/shared';
import { authUser, requirePermission } from '../middleware/auth';
import { Order, Reservation, Table, type OrderT, type ReservationT, type TableT } from '../models';
import { audit } from '../services/audit';
import { generateBill, serializeOrder } from '../services/orders';
import { serializeReservation } from '../services/reservations';
import { changeTableStatus, emitTable, listTablesLive, seatTable } from '../services/tables';
import { conflict, notFound } from '../utils/errors';
import { parse } from '../utils/validate';
import { param, staffRestaurant } from './context';

export const tablesRouter = Router();

const tableBody = z.object({
  number: z.string().trim().min(1).max(10).regex(/^[A-Za-z0-9-]+$/, 'Letters, digits and dashes only'),
  capacity: z.number().int().min(1).max(50),
  minCapacity: z.number().int().min(1).max(50).optional(),
  location: z.string().trim().max(60).optional(),
  layout: z.object({ x: z.number(), y: z.number(), shape: z.enum(['square', 'round', 'rect']) }).partial().optional(),
  isReservable: z.boolean().optional(),
});

tablesRouter.get('/', requirePermission('tables:read'), async (req, res) => {
  const r = await staffRestaurant(req);
  const includeInactive = req.query.includeInactive === 'true';
  res.json({ tables: await listTablesLive(r, { includeInactive }) });
});

tablesRouter.get('/:id', requirePermission('tables:read'), async (req, res) => {
  const r = await staffRestaurant(req);
  const id = parse(objectId, param(req, 'id'));
  const live = (await listTablesLive(r, { includeInactive: true })).find((t) => t.id === id);
  if (!live) throw notFound('Table');
  const sessionId = live.session?.sessionId;
  const [orders, reservation, upcoming] = await Promise.all([
    sessionId ? Order.find({ sessionId }).sort({ createdAt: 1 }).lean<OrderT[]>() : [],
    live.session?.reservationId ? Reservation.findById(live.session.reservationId).lean<ReservationT>() : null,
    Reservation.find({ tableId: id, status: { $in: ['pending', 'confirmed'] }, startAt: { $gte: new Date() } })
      .sort({ startAt: 1 })
      .limit(5)
      .lean<ReservationT[]>(),
  ]);
  res.json({
    ...live,
    orders: orders.map(serializeOrder),
    reservation: reservation ? serializeReservation(reservation) : null,
    upcomingReservations: upcoming.map((u) => serializeReservation(u)),
  });
});

tablesRouter.post('/', requirePermission('tables:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(tableBody, req.body);
  if ((body.minCapacity ?? 1) > body.capacity) throw conflict('INVALID_CAPACITY', 'Minimum seats cannot exceed capacity');
  const exists = await Table.exists({ restaurantId: r._id, number: body.number.toUpperCase() });
  if (exists) throw conflict('DUPLICATE_TABLE', `Table ${body.number.toUpperCase()} already exists`);
  const t = await Table.create({ ...body, restaurantId: r._id });
  audit(req, { action: 'table.create', entity: 'table', entityId: t._id.toString(), meta: body });
  emitTable(r._id.toString(), t._id);
  res.status(201).json(t);
});

tablesRouter.patch('/:id', requirePermission('tables:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(tableBody.partial().extend({ isActive: z.boolean().optional() }), req.body);
  const t = await Table.findOne({ _id: param(req, 'id'), restaurantId: r._id }).lean<TableT>();
  if (!t) throw notFound('Table');
  const capacity = body.capacity ?? t.capacity;
  if ((body.minCapacity ?? t.minCapacity ?? 1) > capacity) throw conflict('INVALID_CAPACITY', 'Minimum seats cannot exceed capacity');
  if (body.isActive === false && t.status !== 'available' && t.status !== 'maintenance') {
    throw conflict('TABLE_IN_USE', 'Free the table before deactivating it');
  }
  if (body.isActive === false) {
    const future = await Reservation.exists({ tableId: t._id, status: { $in: ['pending', 'confirmed'] }, startAt: { $gte: new Date() } });
    if (future) throw conflict('TABLE_HAS_BOOKINGS', 'Move or cancel upcoming reservations for this table first');
  }
  const updated = await Table.findByIdAndUpdate(t._id, { $set: body }, { new: true, runValidators: true });
  audit(req, { action: 'table.update', entity: 'table', entityId: t._id.toString(), meta: body });
  emitTable(r._id.toString(), t._id);
  res.json(updated);
});

/** Soft delete: history (orders, bills) keeps pointing at the table. */
tablesRouter.delete('/:id', requirePermission('tables:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const t = await Table.findOne({ _id: param(req, 'id'), restaurantId: r._id }).lean<TableT>();
  if (!t) throw notFound('Table');
  if (t.status !== 'available' && t.status !== 'maintenance') throw conflict('TABLE_IN_USE', 'Free the table first');
  const future = await Reservation.exists({ tableId: t._id, status: { $in: ['pending', 'confirmed'] }, startAt: { $gte: new Date() } });
  if (future) throw conflict('TABLE_HAS_BOOKINGS', 'Move or cancel upcoming reservations for this table first');
  await Table.updateOne({ _id: t._id }, { $set: { isActive: false } });
  audit(req, { action: 'table.deactivate', entity: 'table', entityId: t._id.toString() });
  emitTable(r._id.toString(), t._id);
  res.status(204).end();
});

tablesRouter.patch('/:id/status', requirePermission('tables:operate'), async (req, res) => {
  const r = await staffRestaurant(req);
  const { status } = parse(z.object({ status: z.enum(TABLE_STATUSES) }), req.body);
  const t = await changeTableStatus(r, param(req, 'id'), status);
  audit(req, { action: 'table.status', entity: 'table', entityId: param(req, 'id'), meta: { status } });
  res.json(t);
});

tablesRouter.post('/:id/seat', requirePermission('tables:operate'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(
    z.object({
      guests: z.number().int().min(1).max(50),
      customerName: z.string().trim().max(80).optional(),
      reservationId: objectId.optional(),
      waiterId: objectId.optional(),
    }),
    req.body,
  );
  const result = await seatTable(r, param(req, 'id'), body, authUser(req).id);
  audit(req, { action: 'table.seat', entity: 'table', entityId: param(req, 'id'), meta: body });
  res.status(201).json(result);
});

tablesRouter.post('/:id/bill', requirePermission('billing:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const bill = await generateBill(r, param(req, 'id'), authUser(req));
  audit(req, { action: 'bill.generate', entity: 'bill', entityId: bill._id.toString(), meta: { total: bill.total } });
  res.status(201).json(bill);
});
