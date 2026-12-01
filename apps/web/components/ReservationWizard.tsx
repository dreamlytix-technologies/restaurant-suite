'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { publicReservationSchema } from '@restaurant-os/shared/schemas';
import type { AvailabilityResponse, PublicReservation, PublicRestaurant } from '@restaurant-os/shared/types';
import { ApiError, apiFetch } from '@/lib/api';
import { addDaysIso, longDate, time12, todayInZone, weekdayOf } from '@/lib/format';

type Fields = { name: string; phone: string; email: string; specialRequests: string };
type FieldErrors = Partial<Record<keyof Fields, string>>;

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function closedReason(r: PublicRestaurant, iso: string): string | null {
  const holiday = r.holidays.find((h) => h.date === iso);
  if (holiday) return holiday.reason || 'Closed';
  const d = r.openingHours.find((h) => h.day === weekdayOf(iso));
  return !d || d.closed || d.periods.length === 0 ? 'Closed' : null;
}

const monthKey = (iso: string) => iso.slice(0, 7); // YYYY-MM
function shiftMonth(key: string, by: number) {
  const [y = 0, m = 1] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}
const monthTitle = (key: string) =>
  new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key}-01T00:00:00Z`));
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/* ------------------------------------------------------------------ calendar */

function MonthCalendar({
  r,
  today,
  lastDay,
  value,
  onChange,
}: {
  r: PublicRestaurant;
  today: string;
  lastDay: string;
  value: string;
  onChange: (iso: string) => void;
}) {
  const first = monthKey(today);
  const last = monthKey(lastDay);
  const [month, setMonth] = useState(() => monthKey(value));

  const cells = useMemo(() => {
    const start = `${month}-01`;
    const lead = (weekdayOf(start) + 6) % 7; // Monday-first grid
    const [y = 0, m = 1] = month.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return [...Array<null>(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => addDaysIso(start, i))];
  }, [month]);

  return (
    <div className="font-cal">
      <div className="flex items-center justify-between">
        <p className="text-lg font-medium tracking-wide" aria-live="polite">
          {monthTitle(month)}
        </p>
        <div className="flex gap-1">
          {(
            [
              [-1, 'Previous month', '‹', month <= first],
              [1, 'Next month', '›', month >= last],
            ] as const
          ).map(([by, label, glyph, disabled]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              disabled={disabled}
              onClick={() => setMonth((k) => shiftMonth(k, by))}
              className="grid h-9 w-9 place-items-center rounded-full text-xl text-sand transition-colors hover:bg-ink-3 hover:text-ivory disabled:pointer-events-none disabled:opacity-25"
            >
              {glyph}
            </button>
          ))}
        </div>
      </div>

      <div role="grid" aria-label={monthTitle(month)} className="mt-5 grid grid-cols-7 gap-y-1.5 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} role="columnheader" className="pb-2 text-[0.7rem] font-medium uppercase tracking-[0.18em] text-muted">
            {w}
          </div>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <div key={`pad-${i}`} role="gridcell" />;
          const inWindow = iso >= today && iso <= lastDay;
          const closed = inWindow ? closedReason(r, iso) : null;
          const bookable = inWindow && !closed;
          const selected = iso === value;
          const day = Number(iso.slice(8));
          const label = `${longDate(iso)}${iso === today ? ', today' : ''}${closed ? `, ${closed.toLowerCase()}` : !inWindow ? ', not bookable' : ''}`;
          return (
            <div key={iso} role="gridcell" className="flex justify-center">
              <button
                type="button"
                disabled={!bookable}
                aria-pressed={selected}
                aria-label={label}
                title={closed ?? (!inWindow && iso > today ? 'Not open for booking yet' : undefined)}
                onClick={() => onChange(iso)}
                className={`relative grid h-11 w-11 place-items-center rounded-full text-[0.95rem] transition-colors ${
                  selected
                    ? 'bg-saffron font-semibold text-ink'
                    : bookable
                      ? 'bg-ink-3 font-medium text-ivory hover:bg-saffron/20'
                      : closed
                        ? 'cursor-not-allowed font-light text-muted line-through decoration-muted/60'
                        : 'cursor-default font-light text-muted/35'
                }`}
              >
                {day}
                {iso === today && (
                  <span className={`absolute bottom-1.5 h-1 w-1 rounded-full ${selected ? 'bg-ink' : 'bg-saffron'}`} aria-hidden="true" />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- form */

export function ReservationWizard({ restaurant: r }: { restaurant: PublicRestaurant }) {
  const router = useRouter();
  const uid = useId();
  const today = useMemo(() => todayInZone(r.timezone), [r.timezone]);
  const windowDays = r.reservation.maxAdvanceDays;
  const lastDay = addDaysIso(today, windowDays);
  const bookableDays = useMemo(
    () => Array.from({ length: windowDays + 1 }, (_, i) => addDaysIso(today, i)).filter((d) => !closedReason(r, d)),
    [r, today, windowDays],
  );

  const [date, setDate] = useState(() => bookableDays[0] ?? today);
  const [guests, setGuests] = useState(2);
  const [time, setTime] = useState<string | null>(null);
  const [tableId, setTableId] = useState<string>(''); // '' = best available
  const [fields, setFields] = useState<Fields>({ name: '', phone: '', email: '', specialRequests: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [honeypot, setHoneypot] = useState('');

  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const timesRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await apiFetch<AvailabilityResponse>(`/availability?date=${date}&guests=${guests}`, { cache: 'no-store', signal });
        setAvailability(data);
        // keep the chosen time only if it is still bookable
        setTime((t) => (t && data.slots.some((s) => s.time === t && s.available) ? t : null));
      } catch (err) {
        if ((err as Error).name === 'AbortError' || signal?.aborted) return;
        setLoadError(err instanceof ApiError ? err.message : 'Could not load times.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [date, guests],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const slot = availability?.slots.find((s) => s.time === time) ?? null;
  useEffect(() => {
    if (tableId && slot && !slot.tables.some((t) => t.id === tableId)) setTableId('');
  }, [slot, tableId]);

  const groups = useMemo(() => {
    const slots = availability?.slots ?? [];
    return [
      { label: 'Lunch', slots: slots.filter((s) => s.time < '17:00') },
      { label: 'Dinner', slots: slots.filter((s) => s.time >= '17:00') },
    ].filter((g) => g.slots.length > 0);
  }, [availability]);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFields((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (!time) {
      setNotice('Please choose a time first.');
      timesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const payload = { date, time, guests, tableId: tableId || null, ...fields, website: honeypot || undefined };
    const parsed = publicReservationSchema.safeParse(payload);
    if (!parsed.success) {
      const fe: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as keyof Fields;
        if (k in fields && !fe[k]) fe[k] = issue.message;
      }
      setErrors(fe);
      document.getElementById(`${uid}-${Object.keys(fe)[0]}`)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<PublicReservation>('/reservations', { method: 'POST', body: JSON.stringify(payload) });
      router.push(`/reservation/${res.code}?new=1`);
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiError) {
        if (['SLOT_UNAVAILABLE', 'TIME_NOT_BOOKABLE', 'RESTAURANT_CLOSED'].includes(err.code)) {
          setNotice(err.message);
          setTime(null);
          void load();
          timesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        const fieldList = (err.details as { fields?: { path: string; message: string }[] } | undefined)?.fields;
        if (fieldList?.length) {
          setErrors(Object.fromEntries(fieldList.filter((f) => f.path in fields).map((f) => [f.path, f.message])));
        }
        setNotice(err.message);
      } else {
        setNotice('Something went wrong. Please try again.');
      }
    }
  }

  const canSubmit = !!time && !submitting;
  const label = 'mb-3 block text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-muted';

  return (
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-10">
      {/* ------------------------------------------------ left: date + guests */}
      <div className="space-y-6 lg:sticky lg:top-28 lg:self-start">
        <div className="card p-6 sm:p-7">
          <MonthCalendar r={r} today={today} lastDay={lastDay} value={date} onChange={setDate} />
        </div>

        <div className="card flex items-center justify-between gap-4 px-6 py-4">
          <span id={`${uid}-guests`} className="text-sm text-sand">
            Guests
          </span>
          <div role="group" aria-labelledby={`${uid}-guests`} className="flex items-center gap-1 font-cal">
            <button
              type="button"
              className="grid h-10 w-10 place-items-center rounded-full text-xl text-sand hover:bg-ink-3 hover:text-ivory disabled:opacity-30"
              onClick={() => setGuests((g) => Math.max(1, g - 1))}
              disabled={guests <= 1}
              aria-label="Fewer guests"
            >
              −
            </button>
            <output aria-live="polite" className="w-10 text-center text-2xl font-medium">
              {guests}
            </output>
            <button
              type="button"
              className="grid h-10 w-10 place-items-center rounded-full text-xl text-sand hover:bg-ink-3 hover:text-ivory disabled:opacity-30"
              onClick={() => setGuests((g) => Math.min(r.reservation.maxGuests, g + 1))}
              disabled={guests >= r.reservation.maxGuests}
              aria-label="More guests"
            >
              +
            </button>
          </div>
        </div>
        {guests >= r.reservation.maxGuests && (
          <p className="-mt-3 px-2 text-sm text-sand">
            Larger group? Call{' '}
            <a className="text-ivory underline decoration-saffron underline-offset-4" href={`tel:${r.phone.replace(/\s/g, '')}`}>
              {r.phone}
            </a>
          </p>
        )}
      </div>

      {/* ------------------------------------------- right: time, details, confirm */}
      <div className="min-w-0 space-y-10">
        <section aria-labelledby={`${uid}-time`}>
          <h2 id={`${uid}-time`} className={label}>
            Time · {shortDate(date)}
          </h2>
          <div ref={timesRef} aria-live="polite" aria-busy={loading}>
            {loading && (
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5" aria-label="Loading times">
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="h-9 animate-pulse rounded-full bg-ink-3" />
                ))}
              </div>
            )}
            {!loading && loadError && (
              <div className="rounded-2xl border border-danger/50 bg-danger/10 p-4 text-sm">
                {loadError}{' '}
                <button type="button" className="underline" onClick={() => void load()}>
                  Retry
                </button>
              </div>
            )}
            {!loading && !loadError && availability && (availability.closed || availability.slots.length === 0) && (
              <p className="text-sand">{availability.reason ?? 'No tables left on this day.'} Try another date.</p>
            )}
            {!loading &&
              !loadError &&
              groups.map((g) => (
                <fieldset key={g.label} className="mb-5 min-w-0 last:mb-0">
                  <legend className="mb-2 text-sm text-sand">{g.label}</legend>
                  <div className="grid grid-cols-4 gap-1.5 font-cal sm:grid-cols-5">
                    {g.slots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        disabled={!s.available}
                        aria-pressed={time === s.time}
                        onClick={() => {
                          setTime(s.time);
                          setNotice(null);
                        }}
                        className={`min-h-9 rounded-full px-2 text-[13px] transition-colors ${
                          time === s.time
                            ? 'bg-saffron font-semibold text-ink'
                            : s.available
                              ? 'border border-line hover:border-saffron'
                              : 'cursor-not-allowed text-muted/40 line-through'
                        }`}
                        aria-label={`${time12(s.time)}${s.available ? '' : ', fully booked'}`}
                      >
                        {time12(s.time)}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
          </div>

          {slot && slot.tables.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <label htmlFor={`${uid}-table`} className="text-sm text-sand">
                Seating
              </label>
              <select id={`${uid}-table`} className="field w-auto min-h-10 py-1.5 text-sm" value={tableId} onChange={(e) => setTableId(e.target.value)}>
                <option value="">Best available</option>
                {slot.tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    Table {t.number.replace(/^T/, '')} · {t.location || 'Dining room'} · seats {t.capacity}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        <section aria-labelledby={`${uid}-details`}>
          <h2 id={`${uid}-details`} className={label}>
            Your details
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ['name', 'Full name', 'text', 'name'],
                ['phone', 'Mobile number', 'tel', 'tel'],
                ['email', 'Email', 'email', 'email'],
              ] as const
            ).map(([k, text, type, auto]) => (
              <div key={k} className={k === 'email' ? 'sm:col-span-2' : ''}>
                <label htmlFor={`${uid}-${k}`} className="sr-only">
                  {text}
                </label>
                <input
                  id={`${uid}-${k}`}
                  type={type}
                  autoComplete={auto}
                  inputMode={type === 'tel' ? 'tel' : undefined}
                  placeholder={text}
                  className="field"
                  value={fields[k]}
                  onChange={set(k)}
                  aria-invalid={!!errors[k]}
                  aria-describedby={errors[k] ? `${uid}-${k}-err` : undefined}
                  required
                />
                {errors[k] && (
                  <p id={`${uid}-${k}-err`} className="mt-1.5 text-sm text-danger">
                    {errors[k]}
                  </p>
                )}
              </div>
            ))}
            <div className="sm:col-span-2">
              <label htmlFor={`${uid}-specialRequests`} className="sr-only">
                Special requests (optional)
              </label>
              <textarea
                id={`${uid}-specialRequests`}
                rows={2}
                maxLength={500}
                placeholder="Special requests (optional)"
                className="field resize-y"
                value={fields.specialRequests}
                onChange={set('specialRequests')}
              />
            </div>
            {/* honeypot: hidden from people and assistive tech, bots fill it */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
              </label>
            </div>
          </div>
        </section>

        <div className="border-t border-line pt-6">
          {notice && (
            <p role="alert" className="mb-4 rounded-xl border border-danger/50 bg-danger/10 p-3 text-sm">
              {notice}
            </p>
          )}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-cal text-lg">
              {shortDate(date)}
              <span className="text-muted"> · </span>
              {time ? time12(time) : <span className="text-muted">choose a time</span>}
              <span className="text-muted"> · </span>
              {guests} {guests === 1 ? 'guest' : 'guests'}
            </p>
            <button type="submit" className="btn btn-primary sm:min-w-56" disabled={!canSubmit} aria-disabled={!canSubmit}>
              {submitting ? 'Confirming…' : 'Confirm reservation'}
            </button>
          </div>
          <p className="mt-3 text-xs text-muted">Instant confirmation. You can cancel from your confirmation page.</p>
        </div>
      </div>
    </form>
  );
}
