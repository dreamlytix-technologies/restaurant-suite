// UI-phase mock backend. Mirrors the public API's contract and rules (opening hours, lead time, slot holds,
// no double-booking) using in-memory data, so the website is fully usable before the real API is wired in.
// Switch with DATA_SOURCE=api in .env.local once the backend is ready.
import { randomInt } from 'node:crypto';
import { contactSchema, publicReservationSchema } from '@restaurant-os/shared/schemas';
import type {
  AvailabilityResponse,
  OpeningDay,
  PublicMenuCategory,
  PublicReservation,
  PublicRestaurant,
} from '@restaurant-os/shared/types';
import type { ReservationStatus } from '@restaurant-os/shared/constants';
import menuJson from '@restaurant-os/shared/mock/menu.json';
import restaurantJson from '@restaurant-os/shared/mock/restaurant.json';
import tablesJson from '@restaurant-os/shared/mock/tables.json';

export class MockError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

const rules = restaurantJson.rules;
export const restaurant = restaurantJson as unknown as PublicRestaurant;
export const menu = menuJson as PublicMenuCategory[];
const tables = tablesJson;
const SLOT = 15;

type Stored = PublicReservation & { phone: string; email: string; tableId: string; holds: string[] };
// survives dev hot-reloads
const g = globalThis as unknown as { __mockStore?: { reservations: Map<string, Stored>; holds: Set<string> } };
const store = (g.__mockStore ??= { reservations: new Map(), holds: new Set() });

// ---------------------------------------------------------------- time helpers (restaurant timezone)
const tz = restaurant.timezone;
const toMin = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const toHhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function zoneOffset(date: string): string {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' })
    .formatToParts(new Date(`${date}T12:00:00Z`))
    .find((p) => p.type === 'timeZoneName')?.value;
  const off = part?.replace('GMT', '') || '+00:00';
  return off === '' ? '+00:00' : off;
}
const instant = (date: string, time: string) => new Date(`${date}T${time}:00${zoneOffset(date)}`);

function nowInZone() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

// ---------------------------------------------------------------- rules
function bookableTimes(date: string): { closed: boolean; reason?: string; times: string[] } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { closed: true, reason: 'Invalid date', times: [] };
  const now = nowInZone();
  const diff = daysBetween(now.date, date);
  if (diff < 0) return { closed: true, reason: 'That date has passed', times: [] };
  if (diff > rules.maxAdvanceDays) return { closed: true, reason: `You can book today or up to ${rules.maxAdvanceDays} days ahead.`, times: [] };
  const holiday = restaurant.holidays.find((h) => h.date === date);
  if (holiday) return { closed: true, reason: holiday.reason || 'Closed for a holiday', times: [] };
  const day = (restaurant.openingHours as OpeningDay[]).find((d) => d.day === new Date(`${date}T00:00:00Z`).getUTCDay());
  if (!day || day.closed || !day.periods.length) return { closed: true, reason: 'Closed on this day', times: [] };
  const earliest = diff === 0 ? now.minutes + rules.minAdvanceMinutes : -1;
  const times: string[] = [];
  for (const p of day.periods) {
    for (let m = toMin(p.open); m <= toMin(p.close) - rules.durationMinutes; m += rules.slotIntervalMinutes) if (m >= earliest) times.push(toHhmm(m));
  }
  return { closed: false, times, reason: times.length ? undefined : 'No more bookable times today' };
}

/** 15-minute hold keys a booking needs: its stay plus the turnover buffer. */
function holdKeys(tableId: string, date: string, time: string) {
  const start = toMin(time);
  const end = start + rules.durationMinutes + rules.bufferMinutes;
  const keys: string[] = [];
  for (let m = start; m < end; m += SLOT) keys.push(`${tableId}|${date}|${m}`);
  return keys;
}

/** A believable busy restaurant: some tables are pre-booked, deterministically per date. */
function demoBooked(tableIdx: number, date: string, time: string) {
  const seed = (tableIdx * 31 + toMin(time) / 15 + Number(date.slice(8))) % 9;
  return toMin(time) >= 19 * 60 + 30 && toMin(time) <= 21 * 60 ? seed < 5 : seed < 2;
}

function freeTables(date: string, time: string, guests: number) {
  return tables
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.capacity >= guests && t.minCapacity <= guests)
    .filter(({ t, i }) => !demoBooked(i, date, time) && holdKeys(t.id, date, time).every((k) => !store.holds.has(k)))
    .sort((a, b) => a.t.capacity - b.t.capacity)
    .map(({ t }) => t);
}

// ---------------------------------------------------------------- public operations
export function availability(date: string, guests: number): AvailabilityResponse {
  if (!Number.isInteger(guests) || guests < 1) throw new MockError(400, 'BAD_REQUEST', 'Guests must be at least 1');
  if (guests > rules.maxGuests) return { date, timezone: tz, closed: true, reason: `For parties over ${rules.maxGuests}, please call us`, slots: [] };
  const plan = bookableTimes(date);
  if (plan.closed || !plan.times.length) return { date, timezone: tz, closed: plan.closed, reason: plan.reason, slots: [] };
  return {
    date,
    timezone: tz,
    closed: false,
    slots: plan.times.map((time) => {
      const free = freeTables(date, time, guests);
      return {
        time,
        startAt: instant(date, time).toISOString(),
        available: free.length > 0,
        tables: free.map((t) => ({ id: t.id, number: t.number, capacity: t.capacity, location: t.location })),
      };
    }),
  };
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => `RSV-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;

function toPublic(s: Stored): PublicReservation {
  const { phone: _p, email: _e, tableId: _t, holds: _h, ...pub } = s;
  return pub;
}

export function createReservation(body: unknown): PublicReservation {
  const parsed = publicReservationSchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw new MockError(400, 'BAD_REQUEST', fields[0]?.message ?? 'Invalid input', { fields });
  }
  const input = parsed.data;
  if (input.guests > rules.maxGuests) throw new MockError(400, 'BAD_REQUEST', `For parties over ${rules.maxGuests}, please call the restaurant`);
  const plan = bookableTimes(input.date);
  if (plan.closed) throw new MockError(409, 'RESTAURANT_CLOSED', plan.reason ?? 'Closed');
  if (!plan.times.includes(input.time)) throw new MockError(409, 'TIME_NOT_BOOKABLE', 'That time is not available for booking. Please pick another slot.');

  const start = toMin(input.time);
  const duplicate = [...store.reservations.values()].some(
    (r) => r.phone === input.phone && r.date === input.date && ['pending', 'confirmed'].includes(r.status) && Math.abs(toMin(r.time) - start) < rules.durationMinutes,
  );
  if (duplicate) throw new MockError(409, 'DUPLICATE_RESERVATION', 'You already have a reservation around this time. Check your confirmation message.');

  const free = freeTables(input.date, input.time, input.guests);
  const table = input.tableId ? free.find((t) => t.id === input.tableId) : free[0];
  if (!table) {
    throw new MockError(
      409,
      'SLOT_UNAVAILABLE',
      input.tableId ? 'Sorry, that table was just booked for this time. Please choose another table or time.' : 'Sorry, this time was just fully booked. Please choose another time.',
    );
  }
  const holds = holdKeys(table.id, input.date, input.time);
  // check-and-set in one synchronous step: no other request can interleave in this process
  if (holds.some((k) => store.holds.has(k))) throw new MockError(409, 'SLOT_UNAVAILABLE', 'Sorry, this time was just booked. Please choose another time.');
  holds.forEach((k) => store.holds.add(k));

  let code = newCode();
  while (store.reservations.has(code)) code = newCode();
  const startAt = instant(input.date, input.time);
  const r: Stored = {
    code,
    status: 'confirmed' as ReservationStatus,
    name: input.name.split(' ')[0] ?? input.name,
    guests: input.guests,
    date: input.date,
    time: input.time,
    startAt: startAt.toISOString(),
    endAt: new Date(startAt.getTime() + rules.durationMinutes * 60_000).toISOString(),
    table: { number: table.number, location: table.location },
    specialRequests: input.specialRequests || undefined,
    restaurant: { name: restaurant.name, phone: restaurant.phone, address: `${restaurant.address.line1}, ${restaurant.address.city}` },
    phone: input.phone,
    email: input.email,
    tableId: table.id,
    holds,
  };
  store.reservations.set(code, r);
  return toPublic(r);
}

export function getReservation(code: string): PublicReservation | null {
  const r = store.reservations.get(code.toUpperCase());
  return r ? toPublic(r) : null;
}

export function cancelReservation(code: string, phoneRaw: unknown): PublicReservation {
  const r = store.reservations.get(code.toUpperCase());
  const phone = typeof phoneRaw === 'string' ? phoneRaw.replace(/\D/g, '').slice(-10) : '';
  if (!r || r.phone.replace(/\D/g, '').slice(-10) !== phone) throw new MockError(404, 'NOT_FOUND', 'Reservation not found');
  if (!['pending', 'confirmed'].includes(r.status)) throw new MockError(409, 'CANNOT_CANCEL', 'This reservation can no longer be cancelled online. Please call us.');
  r.status = 'cancelled';
  r.holds.forEach((k: string) => store.holds.delete(k));
  return toPublic(r);
}

export function submitContact(body: unknown) {
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) throw new MockError(400, 'BAD_REQUEST', parsed.error.issues[0]?.message ?? 'Invalid input');
  return { ok: true };
}
