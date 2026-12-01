import Link from 'next/link';
import type { PublicRestaurant } from '@restaurant-os/shared/types';
import { weekRows } from '@/lib/format';
import { Logo } from './Logo';

export function Footer({ restaurant: r, address }: { restaurant: PublicRestaurant | null; address?: string }) {
  const year = new Date().getFullYear();
  return (
    <footer className="grain border-t border-line bg-ink-2">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <Logo className="h-10 w-10 text-saffron" />
            <span className="display text-3xl">{r?.name ?? 'Saffron & Ember'}</span>
          </div>
          {r?.tagline && <p className="mt-4 max-w-sm text-sand">{r.tagline}</p>}
          <Link href="/reserve" className="btn btn-primary mt-8">
            Reserve a table
          </Link>
        </div>

        <div>
          <h2 className="eyebrow">Find us</h2>
          {r ? (
            <address className="mt-4 space-y-2 not-italic text-sand">
              <p>{address}</p>
              <p>
                <a className="hover:text-ivory" href={`tel:${r.phone.replace(/\s/g, '')}`}>
                  {r.phone}
                </a>
              </p>
              <p>
                <a className="hover:text-ivory" href={`mailto:${r.email}`}>
                  {r.email}
                </a>
              </p>
            </address>
          ) : (
            <p className="mt-4 text-sand">Details are loading — please check back shortly.</p>
          )}
        </div>

        <div>
          <h2 className="eyebrow">Hours</h2>
          <ul className="mt-4 space-y-1.5 text-sm">
            {r &&
              weekRows(r.openingHours).map((d) => (
                <li key={d.day} className="flex justify-between gap-4">
                  <span className="text-sand">{d.name.slice(0, 3)}</span>
                  <span className={d.label === 'Closed' ? 'text-muted' : 'text-ivory'}>{d.label}</span>
                </li>
              ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-line/70">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-xs text-muted sm:flex-row sm:justify-between sm:px-8">
          <p>
            © {year} {r?.name ?? 'Saffron & Ember'}. All rights reserved.
          </p>
          <p>Prices exclude 5% GST. No service charge.</p>
        </div>
      </div>
    </footer>
  );
}
