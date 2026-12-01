import { randomInt } from 'node:crypto';
import mongoose, { Types } from 'mongoose';
import { DateTime } from 'luxon';
import {
  ACTIVE_RESERVATION_STATUSES,
  REALTIME_EVENTS,
  RESERVATION_TRANSITIONS,
  canTransition,
  type AvailabilityResponse,
  type AvailabilityTable,
  type OpeningDay,
  type PublicReservation,
  type ReservationStatus,
} from '@restaurant-os/shared';
import { Customer, Reservation, Table, TableSlotLock, type ReservationT, type RestaurantT, type TableT } from '../models';
import { emitToRestaurant } from '../realtime/io';
import { badRequest, conflict, isDuplicateKeyError, notFound } from '../utils/errors';
import { logger } from '../utils/logger';
import { addMinutes, dayBounds, hhmmToMinutes, minutesToHhmm, slotStarts, todayIn, zoned } from '../utils/time';
import { notifyCustomer, notifyStaff } from './notifications';
import { reservationSettings } from './restaurantSettings';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L confusion
export function generateReservationCode(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `RSV-${s}`;
}

// -------------------------------------------------------------- opening rules

export interface DayPlan {
  closed: boolean;
  reason?: string;
  times: string[]; // bookable start times, HH:mm
}

/** Pure function: which start times can be booked on `date` given hours, holidays and lead-time rules. */
export function bookableTimes(
  r: Pick<RestaurantT, 'timezone' | 'openingHours' | 'holidays' | 'reservation'>,
  date: string,
  now = new Date(),
  opts: { ignoreLeadTime?: boolean } = {},
): DayPlan {
  const tz = r.timezone ?? 'Asia/Kolkata';
  const s = reservationSettings(r);
  const day = DateTime.fromISO(date, { zone: tz });
  if (!day.isValid) return { closed: true, reason: 'Invalid date', times: [] };
  const today = DateTime.fromISO(todayIn(tz, now), { zone: tz });
  if (day < today) return { closed: true, reason: 'That date has passed', times: [] };
  if (day > today.plus({ days: s.maxAdvanceDays })) {
    return { closed: true, reason: `You can book today or up to ${s.maxAdvanceDays} days ahead.`, times: [] };
  }
  const holiday = (r.holidays ?? []).find((h) => h.date === date);
  if (holiday) return { closed: true, reason: holiday.reason || 'Closed for a holiday', times: [] };

  const weekday = day.weekday % 7; // luxon: 1=Mon … 7=Sun → 0=Sun
  const hours = ((r.openingHours ?? []) as OpeningDay[]).find((d) => d.day === weekday);
  if (!hours || hours.closed || hours.periods.length === 0) return { closed: true, reason: 'Closed on this day', times: [] };

  const earliest = addMinutes(now, opts.ignoreLeadTime ? 0 : s.minAdvanceMinutes);
  const times: string[] = [];
  for (const p of hours.periods) {
    const open = hhmmToMinutes(p.open);
    const lastSeating = hhmmToMinutes(p.close) - s.durationMinutes;
    for (let m = open; m <= lastSeating; m += s.slotIntervalMinutes) {
      const t = minutesToHhmm(m);
      if (zoned(date, t, tz).toJSDate() >= earliest) times.push(t);
    }
  }
  return { closed: false, times, reason: times.length ? undefined : 'No more bookable times today' };
}

function bookingWindow(r: RestaurantT, date: string, time: string) {
  const s = reservationSettings(r);
  const startAt = zoned(date, time, r.timezone ?? 'Asia/Kolkata').toJSDate();
  const endAt = addMinutes(startAt, s.durationMinutes);
  const lockEnd = addMinutes(endAt, s.bufferMinutes);
  return { startAt, endAt, lockEnd };
}

const fitsParty = (t: Pick<TableT, 'capacity' | 'minCapacity'>, guests: number) =>
  t.capacity >= guests && (t.minCapacity ?? 1) <= guests;

async function reservableTables(restaurantId: Types.ObjectId, guests: number) {
  const tables = await Table.find({ restaurantId, isActive: true, isReservable: true, capacity: { $gte: guests } })
    .sort({ capacity: 1, number: 1 })
    .lean<TableT[]>();
  return tables.filter((t) => fitsParty(t, guests));
}

// ---------------------------------------------------------------- availability

export async function getAvailability(r: RestaurantT, date: string, guests: number, now = new Date()): Promise<AvailabilityResponse> {
  const tz = r.timezone ?? 'Asia/Kolkata';
  const s = reservationSettings(r);
  if (guests > s.maxGuests) {
    return { date, timezone: tz, closed: true, reason: `For parties over ${s.maxGuests}, please call us`, slots: [] };
  }
  const plan = bookableTimes(r, date, now);
  if (plan.closed || plan.times.length === 0) return { date, timezone: tz, closed: plan.closed, reason: plan.reason, slots: [] };

  const tables = await reservableTables(r._id, guests);
  const { start, end } = dayBounds(date, tz);
  const locks = await TableSlotLock.find({
    tableId: { $in: tables.map((t) => t._id) },
    slotStart: { $gte: start, $lt: addMinutes(end, s.durationMinutes + s.bufferMinutes) },
  })
    .select({ tableId: 1, slotStart: 1 })
    .lean();
  const taken = new Set(locks.map((l) => `${l.tableId.toString()}|${l.slotStart.getTime()}`));

  const slots = plan.times.map((time) => {
    const w = bookingWindow(r, date, time);
    const needed = slotStarts(w.startAt, w.lockEnd);
    const free: AvailabilityTable[] = tables
      .filter((t) => needed.every((slot) => !taken.has(`${t._id.toString()}|${slot.getTime()}`)))
      .map((t) => ({ id: t._id.toString(), number: t.number, capacity: t.capacity, location: t.location ?? '' }));
    return { time, startAt: w.startAt.toISOString(), available: free.length > 0, tables: free };
  });
  return { date, timezone: tz, closed: false, slots };
}

// -------------------------------------------------------------------- booking

export interface CreateReservationInput {
  date: string;
  time: string;
  guests: number;
  tableId?: string | null;
  name: string;
  phone: string;
  email?: string;
  specialRequests?: string;
  internalNotes?: string;
}

export interface CreateReservationOptions {
  source: 'website' | 'staff' | 'phone';
  createdBy?: string;
  now?: Date;
  /** Staff may book outside the online rules (e.g. lead time); hours and conflicts still apply. */
  skipLeadTime?: boolean;
}

async function upsertCustomer(restaurantId: Types.ObjectId, name: string, phone: string, email?: string) {
  const update = { $set: { name, ...(email ? { email } : {}) } };
  try {
    return await Customer.findOneAndUpdate({ restaurantId, phone }, update, { upsert: true, new: true }).lean();
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
    // two first-time bookings from the same phone raced on the upsert; the other one created it
    return Customer.findOneAndUpdate({ restaurantId, phone }, update, { new: true }).lean();
  }
}

/**
 * Books a table. Correctness under concurrency comes from the unique (tableId, slotStart) index on
 * table_slot_locks: lock rows and the reservation are written in one transaction, so of two overlapping
 * requests exactly one commits; the other gets E11000 and moves on to the next suitable table (or 409).
 */
export async function createReservation(r: RestaurantT, input: CreateReservationInput, opts: CreateReservationOptions) {
  const s = reservationSettings(r);
  const now = opts.now ?? new Date();
  if (input.guests > s.maxGuests && opts.source === 'website') {
    throw badRequest(`For parties over ${s.maxGuests}, please call the restaurant`);
  }

  const plan = bookableTimes(r, input.date, now, { ignoreLeadTime: opts.skipLeadTime });
  if (plan.closed) throw conflict('RESTAURANT_CLOSED', plan.reason ?? 'The restaurant is closed then');
  if (!plan.times.includes(input.time)) {
    throw conflict('TIME_NOT_BOOKABLE', 'That time is not available for booking. Please pick another slot.');
  }
  const w = bookingWindow(r, input.date, input.time);

  // one active booking per phone number per time window — blocks accidental double submissions
  const overlapping = await Reservation.exists({
    restaurantId: r._id,
    phone: input.phone,
    status: { $in: ACTIVE_RESERVATION_STATUSES },
    startAt: { $lt: w.endAt },
    endAt: { $gt: w.startAt },
  });
  if (overlapping) {
    throw conflict('DUPLICATE_RESERVATION', 'You already have a reservation around this time. Check your confirmation message.');
  }

  let candidates: TableT[];
  if (input.tableId) {
    const t = await Table.findOne({ _id: input.tableId, restaurantId: r._id, isActive: true }).lean<TableT>();
    if (!t) throw notFound('Table');
    if (!fitsParty(t, input.guests)) {
      throw badRequest(`Table ${t.number} seats ${t.minCapacity ?? 1}–${t.capacity} guests`);
    }
    if (!t.isReservable && opts.source === 'website') throw badRequest('That table cannot be booked online');
    candidates = [t];
  } else {
    candidates = await reservableTables(r._id, input.guests);
  }
  if (candidates.length === 0) throw conflict('NO_SUITABLE_TABLE', 'We have no table for that party size.');

  const customer = await upsertCustomer(r._id, input.name, input.phone, input.email);
  const slots = slotStarts(w.startAt, w.lockEnd);
  const status: ReservationStatus = s.autoConfirm || opts.source !== 'website' ? 'confirmed' : 'pending';

  for (const table of candidates) {
    for (let codeAttempt = 0; codeAttempt < 5; codeAttempt++) {
      const reservationId = new Types.ObjectId();
      const code = generateReservationCode();
      const session = await mongoose.startSession();
      try {
        let created: ReservationT | undefined;
        await session.withTransaction(async () => {
          await TableSlotLock.insertMany(
            slots.map((slotStart) => ({ restaurantId: r._id, tableId: table._id, slotStart, reservationId })),
            { session, ordered: true },
          );
          const [doc] = await Reservation.create(
            [
              {
                _id: reservationId,
                restaurantId: r._id,
                code,
                customerId: customer!._id,
                tableId: table._id,
                name: input.name,
                phone: input.phone,
                email: input.email,
                guests: input.guests,
                date: input.date,
                time: input.time,
                startAt: w.startAt,
                endAt: w.endAt,
                status,
                source: opts.source,
                specialRequests: input.specialRequests ?? '',
                internalNotes: input.internalNotes ?? '',
                createdBy: opts.createdBy,
                statusHistory: [{ status, at: now, by: opts.createdBy }],
              },
            ],
            { session },
          );
          created = doc!.toObject() as ReservationT;
        });
        await afterReservationCreated(r, created!, table);
        return { reservation: created!, table };
      } catch (err) {
        if (!isDuplicateKeyError(err)) throw err;
        const pattern = JSON.stringify((err as { keyPattern?: unknown }).keyPattern ?? (err as { message?: string }).message ?? '');
        if (pattern.includes('code')) continue; // reservation code collision: retry with a fresh code
        break; // this table was taken for an overlapping slot: try the next table
      } finally {
        await session.endSession();
      }
    }
  }
  throw conflict(
    'SLOT_UNAVAILABLE',
    input.tableId
      ? 'Sorry, that table was just booked for this time. Please choose another table or time.'
      : 'Sorry, this time was just fully booked. Please choose another time.',
  );
}

async function afterReservationCreated(r: RestaurantT, res: ReservationT, table: TableT) {
  const payload = serializeReservation(res, table);
  emitToRestaurant(r._id.toString(), REALTIME_EVENTS.reservationCreated, payload);
  emitToRestaurant(r._id.toString(), REALTIME_EVENTS.tableUpdated, { tableId: table._id.toString() });
  emitToRestaurant(r._id.toString(), REALTIME_EVENTS.dashboardInvalidate, {});
  const when = DateTime.fromJSDate(res.startAt, { zone: r.timezone ?? 'Asia/Kolkata' }).toFormat("cccc, d LLLL yyyy 'at' h:mm a");
  // notifications never block or fail the booking
  void notifyStaff({
    restaurantId: r._id.toString(),
    type: 'reservation.new',
    title: `New reservation · ${res.guests} guests`,
    body: `${res.name} — ${when}, table ${table.number}`,
    roles: ['admin', 'manager', 'reception'],
    data: { reservationId: res._id.toString(), code: res.code },
  }).catch((err) => logger.warn({ err }, 'staff notify failed'));
  void notifyCustomer({
    restaurantId: r._id.toString(),
    type: res.status === 'confirmed' ? 'reservation.confirmed' : 'reservation.received',
    email: res.email ?? undefined,
    phone: res.phone,
    subject: `Your table at ${r.name} — ${res.code}`,
    text:
      `Hi ${res.name}, your reservation at ${r.name} is ${res.status === 'confirmed' ? 'confirmed' : 'received'}.\n` +
      `Reservation ID: ${res.code}\nWhen: ${when}\nGuests: ${res.guests}\n` +
      `Address: ${r.address.line1}, ${r.address.city}\nQuestions? Call ${r.phone}.`,
    data: { code: res.code },
  }).catch((err) => logger.warn({ err }, 'customer notify failed'));
}

// ------------------------------------------------------------- status changes

export async function releaseReservationLocks(reservationId: Types.ObjectId | string, from?: Date) {
  await TableSlotLock.deleteMany({ reservationId, ...(from ? { slotStart: { $gte: from } } : {}) });
}

export async function updateReservationStatus(
  r: RestaurantT,
  id: string,
  to: ReservationStatus,
  actor: { id?: string } = {},
  extra: { reason?: string } = {},
) {
  const current = await Reservation.findOne({ _id: id, restaurantId: r._id }).lean<ReservationT>();
  if (!current) throw notFound('Reservation');
  if (current.status === to) return current;
  if (!canTransition(RESERVATION_TRANSITIONS, current.status as ReservationStatus, to)) {
    throw conflict('INVALID_TRANSITION', `A ${current.status} reservation cannot be marked ${to}`);
  }
  if (to === 'seated') throw badRequest('Use the seat action to seat a reservation at a table');

  const now = new Date();
  const set: Record<string, unknown> = { status: to };
  if (to === 'arrived') set.arrivedAt = now;
  if (to === 'completed') set.completedAt = now;
  if (to === 'cancelled') Object.assign(set, { cancelledAt: now, cancelReason: extra.reason ?? '' });

  // guard on the previous status so two staff tapping at once cannot both apply a transition
  const updated = await Reservation.findOneAndUpdate(
    { _id: id, restaurantId: r._id, status: current.status },
    { $set: set, $push: { statusHistory: { status: to, at: now, by: actor.id } } },
    { new: true },
  ).lean<ReservationT>();
  if (!updated) throw conflict('STALE_STATUS', 'This reservation was just updated by someone else. Refresh and retry.');

  if (to === 'cancelled' || to === 'no_show') await releaseReservationLocks(updated._id);
  if (to === 'completed') await releaseReservationLocks(updated._id, now);
  if (to === 'no_show') await Customer.updateOne({ _id: updated.customerId }, { $inc: { noShowCount: 1 } });

  const rid = r._id.toString();
  emitToRestaurant(rid, REALTIME_EVENTS.reservationUpdated, serializeReservation(updated));
  emitToRestaurant(rid, REALTIME_EVENTS.tableUpdated, { tableId: updated.tableId.toString() });
  emitToRestaurant(rid, REALTIME_EVENTS.dashboardInvalidate, {});

  if (to === 'arrived') {
    void notifyStaff({
      restaurantId: rid,
      type: 'reservation.arrived',
      title: 'Guest arrived',
      body: `${updated.name} (${updated.guests}) is here for ${updated.time}`,
      roles: ['admin', 'manager', 'reception', 'waiter'],
      data: { reservationId: updated._id.toString() },
    });
  }
  if (to === 'cancelled') {
    void notifyCustomer({
      restaurantId: rid,
      type: 'reservation.cancelled',
      email: updated.email ?? undefined,
      phone: updated.phone,
      subject: `Reservation ${updated.code} cancelled`,
      text: `Hi ${updated.name}, your reservation ${updated.code} at ${r.name} on ${updated.date} ${updated.time} has been cancelled.`,
    });
  }
  return updated;
}

/** Public self-service cancellation: the caller must know both the code and the phone number. */
export async function cancelByCustomer(r: RestaurantT, code: string, phone: string) {
  const res = await Reservation.findOne({ restaurantId: r._id, code: code.toUpperCase(), phone }).lean<ReservationT>();
  if (!res) throw notFound('Reservation');
  if (!['pending', 'confirmed'].includes(res.status)) {
    throw conflict('CANNOT_CANCEL', 'This reservation can no longer be cancelled online. Please call us.');
  }
  return updateReservationStatus(r, res._id.toString(), 'cancelled', {}, { reason: 'Cancelled by guest online' });
}

// ------------------------------------------------------------- serialisation

export function serializeReservation(res: ReservationT, table?: Pick<TableT, 'number' | 'location'> | null) {
  return {
    id: res._id.toString(),
    code: res.code,
    status: res.status,
    source: res.source,
    name: res.name,
    phone: res.phone,
    email: res.email,
    guests: res.guests,
    date: res.date,
    time: res.time,
    startAt: res.startAt.toISOString(),
    endAt: res.endAt.toISOString(),
    tableId: res.tableId?.toString(),
    table: table ? { number: table.number, location: table.location } : undefined,
    specialRequests: res.specialRequests,
    internalNotes: res.internalNotes,
    arrivedAt: res.arrivedAt?.toISOString(),
    seatedAt: res.seatedAt?.toISOString(),
    createdAt: (res as { createdAt?: Date }).createdAt?.toISOString(),
  };
}

/** What a customer may see: no internal notes, no contact details echoed back. */
export function toPublicReservation(res: ReservationT, r: RestaurantT, table?: TableT | null): PublicReservation {
  return {
    code: res.code,
    status: res.status as ReservationStatus,
    name: res.name.split(' ')[0] ?? res.name,
    guests: res.guests,
    date: res.date,
    time: res.time,
    startAt: res.startAt.toISOString(),
    endAt: res.endAt.toISOString(),
    table: table ? { number: table.number, location: table.location ?? '' } : undefined,
    specialRequests: res.specialRequests ?? undefined,
    restaurant: { name: r.name, phone: r.phone, address: `${r.address.line1}, ${r.address.city}` },
  };
}
