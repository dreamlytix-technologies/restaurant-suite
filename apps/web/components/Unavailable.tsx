import Link from 'next/link';

/** Shown when the backend cannot be reached — the site degrades instead of crashing. */
export function Unavailable({ title = 'We’ll be right back' }: { title?: string }) {
  return (
    <section className="mx-auto flex min-h-[80svh] max-w-2xl flex-col items-center justify-center px-6 pt-24 text-center">
      <p className="eyebrow">Temporarily unavailable</p>
      <h1 className="display mt-4 text-5xl">{title}</h1>
      <p className="mt-4 text-sand">Our booking system is taking a short break. Please try again in a minute, or call the restaurant to reserve.</p>
      <Link href="/" className="btn btn-ghost mt-8">
        Try again
      </Link>
    </section>
  );
}
