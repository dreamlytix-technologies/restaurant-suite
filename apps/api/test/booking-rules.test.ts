import { describe, expect, it } from 'vitest';
import { bookableTimes, generateReservationCode } from '../src/services/reservations';
import { displayStatus } from '../src/services/tables';
import { slotStarts, zoned } from '../src/utils/time';

const restaurant = {
  timezone: 'Asia/Kolkata',
  holidays: [{ date: '2026-12-25', reason: 'Christmas' }],
  openingHours: [
    { day: 0, closed: false, periods: [{ open: '12:00', close: '16:00' }] },
    { day: 1, closed: true, periods: [] },
    { day: 2, closed: false, periods: [{ open: '12:00', close: '15:30' }, { open: '19:00', close: '23:30' }] },
    { day: 3, closed: false, periods: [{ open: '19:00', close: '23:00' }] },
    { day: 4, closed: false, periods: [{ open: '19:00', close: '23:00' }] },
    { day: 5, closed: false, periods: [{ open: '19:00', close: '23:00' }] },
    { day: 6, closed: false, periods: [{ open: '19:00', close: '23:00' }] },
  ],
  reservation: { slotIntervalMinutes: 30, durationMinutes: 90, bufferMinutes: 15, minAdvanceMinutes: 60, maxAdvanceDays: 60 },
} as unknown as Parameters<typeof bookableTimes>[0];

// 2026-12-01 is a Tuesday
const now = zoned('2026-11-30', '10:00', 'Asia/Kolkata').toJSDate();

describe('bookableTimes', () => {
  it('lists every seating that finishes before closing, across lunch and dinner', () => {
    const plan = bookableTimes(restaurant, '2026-12-01', now);
    expect(plan.closed).toBe(false);
    expect(plan.times[0]).toBe('12:00');
    expect(plan.times).toContain('14:00'); // 14:00 + 90m = 15:30 close
    expect(plan.times).not.toContain('14:30');
    expect(plan.times).toContain('22:00');
    expect(plan.times).not.toContain('22:30');
    expect(plan.times).not.toContain('17:00');
  });

  it('respects weekly closing days, holidays and the booking horizon', () => {
    expect(bookableTimes(restaurant, '2026-11-30', now).closed).toBe(true); // Monday
    expect(bookableTimes(restaurant, '2026-12-25', now).reason).toBe('Christmas');
    expect(bookableTimes(restaurant, '2027-03-01', now).closed).toBe(true);
    expect(bookableTimes(restaurant, '2026-11-01', now).reason).toMatch(/passed/);
  });

  it('enforces the minimum lead time on the same day', () => {
    const lateMorning = zoned('2026-12-01', '12:10', 'Asia/Kolkata').toJSDate();
    const plan = bookableTimes(restaurant, '2026-12-01', lateMorning);
    expect(plan.times[0]).toBe('13:30'); // 12:10 + 60m → first slot at or after 13:10
    expect(bookableTimes(restaurant, '2026-12-01', lateMorning, { ignoreLeadTime: true }).times[0]).toBe('12:30');
  });
});

describe('slot locks', () => {
  it('covers the whole stay plus buffer in 15-minute slots', () => {
    const start = zoned('2026-12-01', '19:00', 'Asia/Kolkata').toJSDate();
    const end = new Date(start.getTime() + 105 * 60_000);
    const slots = slotStarts(start, end);
    expect(slots).toHaveLength(7);
    expect(slots[0]!.toISOString()).toBe('2026-12-01T13:30:00.000Z');
  });

  it('makes back-to-back bookings share no slot, and overlapping ones share at least one', () => {
    const a = slotStarts(zoned('2026-12-01', '19:00', 'Asia/Kolkata').toJSDate(), zoned('2026-12-01', '20:45', 'Asia/Kolkata').toJSDate());
    const b = slotStarts(zoned('2026-12-01', '20:45', 'Asia/Kolkata').toJSDate(), zoned('2026-12-01', '22:30', 'Asia/Kolkata').toJSDate());
    const c = slotStarts(zoned('2026-12-01', '20:30', 'Asia/Kolkata').toJSDate(), zoned('2026-12-01', '22:15', 'Asia/Kolkata').toJSDate());
    const key = (d: Date) => d.getTime();
    expect(a.some((s) => b.map(key).includes(key(s)))).toBe(false);
    expect(a.some((s) => c.map(key).includes(key(s)))).toBe(true);
  });
});

describe('misc', () => {
  it('generates readable reservation codes', () => {
    const code = generateReservationCode();
    expect(code).toMatch(/^RSV-[A-HJ-NP-Z2-9]{6}$/);
  });
  it('derives "reserved" only for free tables with an imminent booking', () => {
    expect(displayStatus({ status: 'available' }, { startAt: new Date() })).toBe('reserved');
    expect(displayStatus({ status: 'available' }, null)).toBe('available');
    expect(displayStatus({ status: 'occupied' }, { startAt: new Date() })).toBe('occupied');
  });
});
