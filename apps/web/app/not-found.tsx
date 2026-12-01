import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="mx-auto flex min-h-[80svh] max-w-xl flex-col items-center justify-center px-6 pt-24 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display mt-4 text-5xl">We couldn’t find that page</h1>
      <p className="mt-4 text-sand">If you were looking for a reservation, check the Reservation ID in your confirmation message.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className="btn btn-ghost">Home</Link>
        <Link href="/reserve" className="btn btn-primary">Reserve a table</Link>
      </div>
    </section>
  );
}
