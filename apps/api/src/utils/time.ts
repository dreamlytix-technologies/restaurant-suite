import { DateTime } from 'luxon';

/** Granularity of table holds. Opening times / booking intervals must be multiples of this. */
export const SLOT_MINUTES = 15;
const SLOT_MS = SLOT_MINUTES * 60_000;

export function hhmmToMinutes(v: string): number {
  const [h, m] = v.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToHhmm(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Wall-clock date + time in the restaurant's zone → absolute instant. */
export function zoned(date: string, time: string, tz: string): DateTime {
  const dt = DateTime.fromISO(`${date}T${time}`, { zone: tz });
  if (!dt.isValid) throw new Error(`Invalid date/time ${date} ${time} (${tz})`);
  return dt;
}

export function todayIn(tz: string, now = new Date()): string {
  return DateTime.fromJSDate(now, { zone: tz }).toISODate()!;
}

export function dayBounds(date: string, tz: string): { start: Date; end: Date } {
  const start = DateTime.fromISO(date, { zone: tz }).startOf('day');
  return { start: start.toJSDate(), end: start.plus({ days: 1 }).toJSDate() };
}

export const floorToSlot = (d: Date) => new Date(Math.floor(d.getTime() / SLOT_MS) * SLOT_MS);
export const ceilToSlot = (d: Date) => new Date(Math.ceil(d.getTime() / SLOT_MS) * SLOT_MS);

/**
 * Every slot start a booking from `start` to `end` occupies. Boundaries are aligned to absolute 15-minute
 * marks, which also align with local time for every UTC offset that is a multiple of 15 minutes.
 */
export function slotStarts(start: Date, end: Date): Date[] {
  const out: Date[] = [];
  for (let t = floorToSlot(start).getTime(); t < ceilToSlot(end).getTime(); t += SLOT_MS) out.push(new Date(t));
  return out;
}

export const addMinutes = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);
