import type { OpeningDay } from '@restaurant-os/shared/types';

export { formatMoney } from '@restaurant-os/shared/money';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function time12(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function periodsLabel(d: OpeningDay | undefined): string {
  if (!d || d.closed || d.periods.length === 0) return 'Closed';
  return d.periods.map((p) => `${time12(p.open)} – ${time12(p.close)}`).join(' · ');
}

/** Opening hours ordered Monday → Sunday, as people read a week. */
export function weekRows(hours: OpeningDay[]) {
  return [1, 2, 3, 4, 5, 6, 0].map((day) => ({ day, name: DAY_NAMES[day]!, label: periodsLabel(hours.find((h) => h.day === day)) }));
}

/** YYYY-MM-DD for "today" in the restaurant's timezone, independent of the visitor's device zone. */
export function todayInZone(tz: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const weekdayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

export function longDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

export function chipDate(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return {
    weekday: new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' }).format(d),
    day: d.getUTCDate(),
    month: new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(d),
  };
}

export function fullAddress(a: { line1: string; line2?: string; city: string; state: string; postalCode: string }) {
  return [a.line1, a.line2, `${a.city} ${a.postalCode}`, a.state].filter(Boolean).join(', ');
}

/** Is the restaurant open right now (in its own timezone)? */
export function openNow(hours: OpeningDay[], tz: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')?.value ?? '');
  const mins = Number(parts.find((p) => p.type === 'hour')?.value) * 60 + Number(parts.find((p) => p.type === 'minute')?.value);
  const today = hours.find((h) => h.day === wd);
  if (!today || today.closed) return false;
  return today.periods.some((p) => {
    const [oh = 0, om = 0] = p.open.split(':').map(Number);
    const [ch = 0, cm = 0] = p.close.split(':').map(Number);
    return mins >= oh * 60 + om && mins < ch * 60 + cm;
  });
}
