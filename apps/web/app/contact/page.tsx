import type { Metadata } from 'next';
import Link from 'next/link';
import { Unavailable } from '@/components/Unavailable';
import { getRestaurant } from '@/lib/data';
import { fullAddress, openNow, weekRows } from '@/lib/format';

export const revalidate = 60;
export const metadata: Metadata = {
  title: 'Visit & Contact',
  description: 'Address, map, opening hours, phone, email and WhatsApp.',
  alternates: { canonical: '/contact' },
};

export default async function VisitContactPage() {
  const r = await getRestaurant();
  if (!r) return <Unavailable />;
  const tel = r.phone.replace(/\s/g, '');
  const isOpen = openNow(r.openingHours, r.timezone);
  const mapQuery = encodeURIComponent(`${r.name}, ${fullAddress(r.address)}`);

  const ways: { label: string; value: string; href: string; external?: boolean }[] = [
    { label: 'Call', value: r.phone, href: `tel:${tel}` },
    ...(r.whatsapp ? [{ label: 'WhatsApp', value: r.whatsapp, href: `https://wa.me/${r.whatsapp.replace(/\D/g, '')}`, external: true }] : []),
    { label: 'Email', value: r.email, href: `mailto:${r.email}` },
  ];

  return (
    <div className="mx-auto max-w-6xl px-5 pb-24 pt-32 sm:px-8 sm:pt-36">
      <header className="max-w-2xl">
        <p className="eyebrow">Visit &amp; Contact</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">Find us, call us</h1>
        <p className="mt-4 flex items-center gap-2 text-sand">
          <span className={`h-2 w-2 rounded-full ${isOpen ? 'bg-leaf shadow-[0_0_12px_#6f9a5b]' : 'bg-muted'}`} aria-hidden="true" />
          {isOpen ? 'Open now' : 'Closed right now'}
        </p>
      </header>

      {/* ways to reach us */}
      <ul className="mt-10 grid gap-4 sm:grid-cols-3">
        {ways.map((w) => (
          <li key={w.label} className="min-w-0">
            <a
              href={w.href}
              className="card flex h-full items-center justify-between gap-4 p-5 transition-colors hover:border-sand"
              {...(w.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              <span className="min-w-0">
                <span className="block text-sm text-sand">{w.label}</span>
                <span className="mt-1 block truncate font-semibold">{w.value}</span>
              </span>
              <span aria-hidden="true" className="text-saffron">
                →
              </span>
            </a>
          </li>
        ))}
      </ul>

      {/* address + hours | map */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="card p-6">
          <p className="text-sm text-sand">Address</p>
          <address className="mt-1 text-lg not-italic leading-relaxed">{fullAddress(r.address)}</address>
          <a
            className="btn btn-ghost mt-5 min-h-11 text-sm"
            href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Get directions
          </a>
          <table className="mt-8 w-full border-t border-line text-sm">
            <caption className="sr-only">Opening hours</caption>
            <tbody>
              {weekRows(r.openingHours).map((d) => (
                <tr key={d.day} className="border-b border-line/70 last:border-0">
                  <th scope="row" className="py-2.5 text-left font-medium text-sand">
                    {d.name}
                  </th>
                  <td className={`py-2.5 text-right ${d.label === 'Closed' ? 'text-muted' : ''}`}>{d.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="min-h-[360px] overflow-hidden rounded-[24px] border border-line">
          <iframe
            title={`Map showing ${r.name}`}
            src={`https://www.google.com/maps?q=${mapQuery}&output=embed`}
            className="map-frame h-full min-h-[360px] w-full grayscale-[0.6] invert-[0.92] hue-rotate-180"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-line px-6 py-5">
        <p className="text-sand">Want a table? Book online in under a minute.</p>
        <Link href="/reserve" className="btn btn-primary">
          Reserve a table
        </Link>
      </div>
    </div>
  );
}
