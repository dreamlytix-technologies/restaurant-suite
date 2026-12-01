import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CancelReservation } from '@/components/CancelReservation';
import { getReservation } from '@/lib/data';
import { longDate, time12 } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your reservation', robots: { index: false, follow: false } };

const STATUS: Record<string, { label: string; tone: string; text: string }> = {
  confirmed: { label: 'Confirmed', tone: 'bg-leaf/15 text-leaf border-leaf/40', text: 'Your table is booked. We look forward to seeing you.' },
  pending: { label: 'Awaiting confirmation', tone: 'bg-saffron/15 text-saffron border-saffron/40', text: 'We’ve received your request and will confirm shortly.' },
  arrived: { label: 'Checked in', tone: 'bg-leaf/15 text-leaf border-leaf/40', text: 'Welcome! You’re checked in.' },
  seated: { label: 'Seated', tone: 'bg-leaf/15 text-leaf border-leaf/40', text: 'Enjoy your meal.' },
  completed: { label: 'Completed', tone: 'bg-ink-3 text-sand border-line', text: 'Thank you for dining with us.' },
  cancelled: { label: 'Cancelled', tone: 'bg-danger/15 text-danger border-danger/40', text: 'This reservation has been cancelled.' },
  no_show: { label: 'Missed', tone: 'bg-ink-3 text-sand border-line', text: 'We missed you this time — hope to see you soon.' },
};

export default async function ReservationPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ new?: string }> }) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const res = await getReservation(code);
  if (!res) notFound();
  const s = STATUS[res.status] ?? STATUS.confirmed!;
  const justBooked = sp.new === '1' && (res.status === 'confirmed' || res.status === 'pending');
  const calendar = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Dinner at ${res.restaurant.name}`)}&dates=${res.startAt.replace(/[-:]|\.\d{3}/g, '')}/${res.endAt.replace(/[-:]|\.\d{3}/g, '')}&location=${encodeURIComponent(res.restaurant.address)}&details=${encodeURIComponent(`Reservation ${res.code} · ${res.guests} guests`)}`;

  return (
    <div className="mx-auto max-w-3xl px-5 pb-24 pt-32 sm:px-8 sm:pt-40">
      <div className="text-center">
        {justBooked && (
          <div className="mx-auto mb-8 grid h-20 w-20 animate-rise place-items-center rounded-full bg-saffron text-4xl text-ink" aria-hidden="true">
            ✓
          </div>
        )}
        <p className="eyebrow">{justBooked ? 'You’re booked' : 'Reservation'}</p>
        <h1 className="display mt-4 text-5xl sm:text-6xl">{justBooked ? `See you soon, ${res.name}.` : `Hello, ${res.name}.`}</h1>
        <p className="mt-4 text-lg text-sand">{s.text}</p>
      </div>

      <section className="card mt-12 overflow-hidden" aria-label="Reservation details">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line p-6">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted">Reservation ID</p>
            <p className="mt-1 font-mono text-2xl tracking-wider text-saffron">{res.code}</p>
          </div>
          <span className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${s.tone}`}>{s.label}</span>
        </div>
        <dl className="grid gap-px bg-line sm:grid-cols-2">
          {[
            ['Date', longDate(res.date)],
            ['Time', time12(res.time)],
            ['Guests', `${res.guests}`],
            ['Table', res.table ? `${res.table.number} · ${res.table.location}` : 'Assigned on arrival'],
          ].map(([k, v]) => (
            <div key={k} className="bg-ink-2 p-6">
              <dt className="text-sm text-sand">{k}</dt>
              <dd className="mt-1 text-lg font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {res.specialRequests && (
          <div className="border-t border-line p-6">
            <p className="text-sm text-sand">Your note</p>
            <p className="mt-1">{res.specialRequests}</p>
          </div>
        )}
        <div className="border-t border-line p-6 text-sm text-sand">
          <p>
            {res.restaurant.name} · {res.restaurant.address}
          </p>
          <p className="mt-1">
            Need to change something? Call{' '}
            <a className="text-ivory underline decoration-saffron underline-offset-4" href={`tel:${res.restaurant.phone.replace(/\s/g, '')}`}>
              {res.restaurant.phone}
            </a>
            .
          </p>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {(res.status === 'confirmed' || res.status === 'pending') && (
          <a className="btn btn-ghost" href={calendar} target="_blank" rel="noopener noreferrer">
            Add to calendar
          </a>
        )}
        <Link href="/menu" className="btn btn-ghost">
          Browse the menu
        </Link>
      </div>

      {(res.status === 'confirmed' || res.status === 'pending') && <CancelReservation code={res.code} />}
      <p className="mt-10 text-center text-xs text-muted">Save this page or your Reservation ID — you’ll need it to manage your booking.</p>
    </div>
  );
}
