import type { Metadata } from 'next';
import { ReservationWizard } from '@/components/ReservationWizard';
import { Unavailable } from '@/components/Unavailable';
import { getRestaurant } from '@/lib/data';

export const metadata: Metadata = {
  title: 'Reserve a table',
  description: 'See live availability and book your table in under a minute. Instant confirmation.',
  alternates: { canonical: '/reserve' },
};

export default async function ReservePage() {
  const r = await getRestaurant();
  if (!r) return <Unavailable />;
  return (
    <div className="mx-auto max-w-6xl px-5 pb-24 pt-32 sm:px-8 sm:pt-36">
      <header className="mb-10">
        <p className="eyebrow">Reservations</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">Book a table</h1>
      </header>
      <ReservationWizard restaurant={r} />
    </div>
  );
}
