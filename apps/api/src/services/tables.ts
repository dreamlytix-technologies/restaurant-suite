import mongoose, { Types } from 'mongoose';
import {
  ACTIVE_ORDER_STATUSES,
  REALTIME_EVENTS,
  TABLE_TRANSITIONS,
  canTransition,
  type TableDisplayStatus,
  type TableStatus,
} from '@restaurant-os/shared';
import { Bill, Order, Reservation, Table, TableSlotLock, type ReservationT, type RestaurantT, type TableT } from '../models';
import { emitToRestaurant } from '../realtime/io';
import { badRequest, conflict, isDuplicateKeyError, notFound } from '../utils/errors';
import { addMinutes, floorToSlot, slotStarts } from '../utils/time';
import { reservationSettings } from './restaurantSettings';

export function emitTable(restaurantId: string, tableId: string | Types.ObjectId) {
  emitToRestaurant(restaurantId, REALTIME_EVENTS.tableUpdated, { tableId: tableId.toString() });
  emitToRestaurant(restaurantId, REALTIME_EVENTS.dashboardInvalidate, {});
}

/** "Reserved" is derived: an available table whose next booking starts within the hold window. */
export function displayStatus(t: Pick<TableT, 'status'>, upcoming?: Pick<ReservationT, 'startAt'> | null): TableDisplayStatus {
  return t.status === 'available' && upcoming ? 'reserved' : (t.status as TableStatus);
}

/** Floor view: every table with its live state, current session, active orders and next reservation. */
export async function listTablesLive(r: RestaurantT, opts: { includeInactive?: boolean; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const s = reservationSettings(r);
  const tables = await Table.find({ restaurantId: r._id, ...(opts.includeInactive ? {} : { isActive: true }) })
    .sort({ number: 1 })
    .lean<TableT[]>();
  const sessionIds = tables.flatMap((t) => (t.session?.sessionId ? [t.session.sessionId] : []));

  const [upcoming, orders, bills] = await Promise.all([
    Reservation.find({
      restaurantId: r._id,
      status: { $in: ['pending', 'confirmed', 'arrived'] },
      startAt: { $lte: addMinutes(now, s.holdWindowMinutes) },
      endAt: { $gt: now },
    })
      .sort({ startAt: 1 })
      .lean<ReservationT[]>(),
    Order.find({ sessionId: { $in: sessionIds }, status: { $ne: 'cancelled' } })
      .select({ tokenNumber: 1, status: 1, total: 1, sessionId: 1, createdAt: 1 })
      .sort({ createdAt: 1 })
      .lean(),
    Bill.find({ sessionId: { $in: sessionIds }, status: 'unpaid' }).select({ sessionId: 1, total: 1, billNumber: 1 }).lean(),
  ]);

  const nextByTable = new Map<string, ReservationT>();
  for (const res of upcoming) if (!nextByTable.has(res.tableId.toString())) nextByTable.set(res.tableId.toString(), res);

  return tables.map((t) => {
    const sid = t.session?.sessionId?.toString();
    const tableOrders = sid ? orders.filter((o) => o.sessionId.toString() === sid) : [];
    const active = tableOrders.filter((o) => (ACTIVE_ORDER_STATUSES as readonly string[]).includes(o.status));
    const next = nextByTable.get(t._id.toString()) ?? null;
    const bill = sid ? bills.find((b) => b.sessionId.toString() === sid) : undefined;
    const kitchenBusy = active.some((o) => ['new', 'accepted', 'preparing'].includes(o.status));
    return {
      id: t._id.toString(),
      number: t.number,
      capacity: t.capacity,
      minCapacity: t.minCapacity,
      location: t.location,
      layout: t.layout,
      isActive: t.isActive,
      isReservable: t.isReservable,
      status: t.status,
      displayStatus: displayStatus(t, t.status === 'available' ? next : null),
      // floor badge: "Order Preparing" / "Ready to serve" on occupied tables
      activity: kitchenBusy ? 'preparing' : active.some((o) => o.status === 'ready') ? 'ready' : null,
      statusChangedAt: t.statusChangedAt?.toISOString(),
      session: t.session
        ? {
            sessionId: sid,
            reservationId: t.session.reservationId?.toString(),
            customerName: t.session.customerName,
            guests: t.session.guests,
            waiterId: t.session.waiterId?.toString(),
            seatedAt: t.session.seatedAt?.toISOString(),
            occupiedMinutes: t.session.seatedAt ? Math.round((now.getTime() - t.session.seatedAt.getTime()) / 60_000) : 0,
          }
        : null,
      orders: tableOrders.map((o) => ({ id: o._id.toString(), token: o.tokenNumber, status: o.status, total: o.total })),
      runningTotal: tableOrders.reduce((sum, o) => sum + o.total, 0),
      bill: bill ? { id: bill._id.toString(), billNumber: bill.billNumber, total: bill.total, paymentStatus: 'unpaid' } : null,
      nextReservation: next
        ? { id: next._id.toString(), code: next.code, name: next.name, guests: next.guests, time: next.time, status: next.status }
        : null,
    };
  });
}

// --------------------------------------------------------------------- seating

interface SeatInput {
  reservationId?: string;
  customerName?: string;
  guests: number;
  waiterId?: string;
}

/**
 * Seat guests (walk-in or reservation). The table flips available → occupied with an atomic conditional
 * update, so two hosts can never seat two parties on the same table.
 */
export async function seatTable(r: RestaurantT, tableId: string, input: SeatInput, actorId?: string) {
  const s = reservationSettings(r);
  const now = new Date();
  const table = await Table.findOne({ _id: tableId, restaurantId: r._id, isActive: true }).lean<TableT>();
  if (!table) throw notFound('Table');
  if (table.status !== 'available') throw conflict('TABLE_NOT_AVAILABLE', `Table ${table.number} is ${table.status.replace('_', ' ')}`);
  if (input.guests > table.capacity) throw badRequest(`Table ${table.number} seats up to ${table.capacity}`);

  let reservation: ReservationT | null = null;
  if (input.reservationId) {
    reservation = await Reservation.findOne({ _id: input.reservationId, restaurantId: r._id }).lean<ReservationT>();
    if (!reservation) throw notFound('Reservation');
    if (!['confirmed', 'arrived', 'pending'].includes(reservation.status)) {
      throw conflict('INVALID_TRANSITION', `A ${reservation.status} reservation cannot be seated`);
    }
  }

  const sessionId = new Types.ObjectId();
  const holdEnd = reservation
    ? addMinutes(reservation.endAt > now ? reservation.endAt : addMinutes(now, s.durationMinutes), s.bufferMinutes)
    : addMinutes(now, s.durationMinutes + s.bufferMinutes);
  const wanted = slotStarts(floorToSlot(now), holdEnd);

  // Which of those slots does someone else hold on this table?
  const others = await TableSlotLock.find({
    tableId: table._id,
    slotStart: { $in: wanted },
    ...(reservation ? { reservationId: { $ne: reservation._id } } : {}),
  })
    .sort({ slotStart: 1 })
    .lean();
  if (others.length && reservation) {
    throw conflict('TABLE_RESERVED', `Table ${table.number} is booked by another party during this reservation`);
  }
  // Walk-ins may sit until the next booking starts; refuse if that booking is (almost) now.
  const firstClash = others[0]?.slotStart;
  const holdSlots = firstClash ? wanted.filter((w) => w < firstClash) : wanted;
  if (!reservation && firstClash && holdSlots.length < 2) {
    throw conflict('TABLE_RESERVED', `Table ${table.number} has a reservation starting now`);
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const updated = await Table.findOneAndUpdate(
        { _id: table._id, status: 'available' },
        {
          $set: {
            status: 'occupied',
            statusChangedAt: now,
            session: {
              sessionId,
              reservationId: reservation?._id,
              customerId: reservation?.customerId,
              customerName: reservation?.name ?? input.customerName ?? 'Walk-in',
              guests: input.guests || reservation?.guests,
              waiterId: input.waiterId ?? actorId,
              seatedAt: now,
            },
          },
        },
        { new: true, session },
      );
      if (!updated) throw conflict('TABLE_NOT_AVAILABLE', `Table ${table.number} was just taken`);

      if (reservation && !reservation.tableId.equals(table._id)) {
        // moving the party to a different table: release the old hold
        await TableSlotLock.deleteMany({ reservationId: reservation._id }, { session });
      }
      const existing = reservation
        ? new Set(
            (await TableSlotLock.find({ reservationId: reservation._id, tableId: table._id }, null, { session }).lean()).map((l) =>
              l.slotStart.getTime(),
            ),
          )
        : new Set<number>();
      const toInsert = holdSlots.filter((slot) => !existing.has(slot.getTime()));
      if (toInsert.length) {
        await TableSlotLock.insertMany(
          toInsert.map((slotStart) => ({
            restaurantId: r._id,
            tableId: table._id,
            slotStart,
            reservationId: reservation?._id,
            sessionId: reservation ? undefined : sessionId,
          })),
          { session, ordered: true },
        );
      }
      if (reservation) {
        const res = await Reservation.findOneAndUpdate(
          { _id: reservation._id, status: reservation.status },
          {
            $set: { status: 'seated', seatedAt: now, tableId: table._id, arrivedAt: reservation.arrivedAt ?? now },
            $push: { statusHistory: { status: 'seated', at: now, by: actorId } },
          },
          { session },
        );
        if (!res) throw conflict('STALE_STATUS', 'Reservation was updated by someone else');
      }
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) throw conflict('TABLE_RESERVED', `Table ${table.number} was just booked for this time`);
    throw err;
  } finally {
    await session.endSession();
  }

  const rid = r._id.toString();
  emitTable(rid, table._id);
  if (reservation) {
    emitToRestaurant(rid, REALTIME_EVENTS.reservationUpdated, { id: reservation._id.toString(), status: 'seated' });
    if (!reservation.tableId.equals(table._id)) emitTable(rid, reservation.tableId);
  }
  return { tableId: table._id.toString(), sessionId: sessionId.toString() };
}

/** Releases every hold that belongs to the table's current seating. */
export async function releaseSessionLocks(table: Pick<TableT, 'session'>, from = new Date()) {
  const sess = table.session;
  if (!sess) return;
  const or: Record<string, unknown>[] = [{ sessionId: sess.sessionId }];
  if (sess.reservationId) or.push({ reservationId: sess.reservationId });
  await TableSlotLock.deleteMany({ $or: or, slotStart: { $gte: floorToSlot(from) } });
}

/** Manual live-status change from the floor (cleaning done, maintenance, empty-table release). */
export async function changeTableStatus(r: RestaurantT, tableId: string, to: TableStatus) {
  const table = await Table.findOne({ _id: tableId, restaurantId: r._id }).lean<TableT>();
  if (!table) throw notFound('Table');
  const from = table.status as TableStatus;
  if (from === to) return table;
  if (!canTransition(TABLE_TRANSITIONS, from, to)) {
    throw conflict('INVALID_TRANSITION', `Table ${table.number} cannot go from ${from} to ${to}`);
  }
  if (to === 'bill_pending') throw badRequest('Generate the bill to move a table to bill pending');
  if (to === 'occupied') throw badRequest('Seat guests or add an order to occupy a table');

  if (from === 'occupied' && to === 'available' && table.session) {
    const hasOrders = await Order.exists({ sessionId: table.session.sessionId, status: { $ne: 'cancelled' } });
    if (hasOrders) throw conflict('TABLE_HAS_ORDERS', 'This table has orders. Settle the bill first.');
  }

  const clearSession = to === 'available' || to === 'maintenance';
  const updated = await Table.findOneAndUpdate(
    { _id: table._id, status: from },
    { $set: { status: to, statusChangedAt: new Date(), ...(clearSession ? { session: null } : {}) } },
    { new: true },
  ).lean<TableT>();
  if (!updated) throw conflict('STALE_STATUS', 'Table was just updated by someone else');
  if (clearSession) {
    await releaseSessionLocks(table);
    if (table.session?.reservationId) {
      await Reservation.updateOne(
        { _id: table.session.reservationId, status: 'seated' },
        { $set: { status: 'completed', completedAt: new Date() }, $push: { statusHistory: { status: 'completed', at: new Date() } } },
      );
    }
  }
  emitTable(r._id.toString(), table._id);
  return updated;
}
