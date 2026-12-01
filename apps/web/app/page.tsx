import Image from 'next/image';
import Link from 'next/link';
import { DishCard } from '@/components/DishCard';
import { Reveal } from '@/components/Reveal';
import { Unavailable } from '@/components/Unavailable';
import { getMenu, getRestaurant } from '@/lib/data';
import { fullAddress, openNow, weekRows } from '@/lib/format';

export const revalidate = 60;

const HERO_FALLBACK = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=2000&q=75';
const STORY_IMAGE = 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1400&q=75';

export default async function HomePage() {
  const [r, menu] = await Promise.all([getRestaurant(), getMenu()]);
  if (!r) return <Unavailable />;
  const featured = (menu ?? []).flatMap((c) => c.items).filter((i) => i.isFeatured).slice(0, 6);
  const isOpen = openNow(r.openingHours, r.timezone);
  const mapQuery = encodeURIComponent(`${r.name}, ${fullAddress(r.address)}`);

  return (
    <>
      {/* ---------------------------------------------------------------- hero */}
      <section className="theme-dark relative flex min-h-[100svh] items-end overflow-hidden text-ivory">
        <Image src={r.heroImageUrl ?? HERO_FALLBACK} alt="" fill priority sizes="100vw" className="animate-fade object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,15,12,0.55)_0%,rgba(18,15,12,0.25)_35%,rgba(18,15,12,0.92)_88%,#120f0c_100%)]" />
        <div className="relative mx-auto w-full max-w-7xl px-5 pb-16 pt-40 sm:px-8 sm:pb-24">
          <p className="eyebrow animate-rise">{r.cuisine.slice(0, 3).join(' · ')}</p>
          <h1 className="display mt-5 max-w-4xl animate-rise text-[clamp(3.2rem,9vw,7.5rem)] [animation-delay:120ms]">
            Fire, spice <em className="text-saffron">&amp;</em> slow evenings.
          </h1>
          <p className="mt-6 max-w-xl animate-rise text-lg leading-relaxed text-sand [animation-delay:240ms]">{r.tagline}</p>
          <div className="mt-10 flex animate-rise flex-wrap gap-3 [animation-delay:360ms]">
            <Link href="/reserve" className="btn btn-primary">
              Reserve a table
              <span aria-hidden="true">→</span>
            </Link>
            <Link href="/menu" className="btn btn-ghost">
              Explore the menu
            </Link>
          </div>
          <p className="mt-10 flex animate-rise items-center gap-2 text-sm text-sand [animation-delay:480ms]">
            <span className={`h-2 w-2 rounded-full ${isOpen ? 'bg-leaf shadow-[0_0_12px_#6f9a5b]' : 'bg-muted'}`} aria-hidden="true" />
            {isOpen ? 'Open now' : 'Closed right now'} · {r.address.line1}, {r.address.city}
          </p>
        </div>
      </section>

      {/* --------------------------------------------------------------- story */}
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-24 sm:px-8 md:grid-cols-2 md:py-32">
        <Reveal>
          <p className="eyebrow">Our kitchen</p>
          <h2 className="display mt-4 text-5xl sm:text-6xl">
            Recipes from home, <br className="hidden sm:block" />
            cooked over open flame.
          </h2>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-sand">{r.description}</p>
          <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-8">
            {[
              ['12h', 'dal on embers'],
              ['24', 'masalas ground daily'],
              ['480°', 'tandoor heat'],
            ].map(([k, v]) => (
              <div key={v}>
                <dt className="display text-4xl text-saffron">{k}</dt>
                <dd className="mt-1 text-xs uppercase tracking-wider text-muted">{v}</dd>
              </div>
            ))}
          </dl>
          <Link href="/about" className="btn btn-ghost mt-10">
            Our story <span aria-hidden="true">→</span>
          </Link>
        </Reveal>
        <Reveal delay={120} className="relative aspect-[4/5] overflow-hidden rounded-[28px]">
          <Image src={STORY_IMAGE} alt="The candle-lit dining room" fill sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" />
        </Reveal>
      </section>

      {/* ---------------------------------------------------------- signatures */}
      {featured.length > 0 && (
        <section className="border-y border-line bg-ink-2/60 py-24 md:py-32" aria-labelledby="signatures">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <Reveal>
                <p className="eyebrow">Signatures</p>
                <h2 id="signatures" className="display mt-4 text-5xl sm:text-6xl">
                  What regulars order
                </h2>
              </Reveal>
              <Link href="/menu" className="btn btn-ghost">
                Full menu
              </Link>
            </div>
            <ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((item, i) => (
                <Reveal as="li" key={item.id} delay={(i % 3) * 90}>
                  <DishCard item={item} currency={r.currency} />
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* --------------------------------------------------------- reserve cta */}
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 md:py-32">
          <Reveal className="theme-dark grain relative overflow-hidden rounded-[32px] text-ivory border border-line bg-[radial-gradient(120%_120%_at_100%_0%,rgba(227,166,63,0.22),transparent_55%),radial-gradient(90%_90%_at_0%_100%,rgba(196,84,45,0.25),transparent_60%),#1b1713] px-8 py-16 text-center sm:px-16">
            <p className="eyebrow">Tables for 1 to {r.reservation.maxGuests}</p>
            <h2 className="display mx-auto mt-4 max-w-3xl text-5xl sm:text-6xl">Your table is a minute away.</h2>
            <p className="mx-auto mt-5 max-w-xl text-sand">
              Pick a date, choose a time that suits you, and get an instant confirmation. Larger party? Call us on{' '}
              <a className="text-ivory underline decoration-saffron underline-offset-4" href={`tel:${r.phone.replace(/\s/g, '')}`}>
                {r.phone}
              </a>
              .
            </p>
            <Link href="/reserve" className="btn btn-primary mt-10">
              Check availability
            </Link>
          </Reveal>
        </div>
      </section>

      {/* --------------------------------------------------------------- visit */}
      <section id="visit" className="mx-auto grid max-w-7xl gap-10 px-5 pb-24 sm:px-8 md:grid-cols-[1fr_1.3fr] md:pb-32">
        <Reveal>
          <p className="eyebrow">Visit</p>
          <h2 className="display mt-4 text-5xl">Hours &amp; location</h2>
          <address className="mt-6 text-lg not-italic leading-relaxed text-sand">{fullAddress(r.address)}</address>
          <div className="mt-6 flex flex-wrap gap-3">
            <a className="btn btn-ghost min-h-11 text-sm" href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`} target="_blank" rel="noopener noreferrer">
              Get directions
            </a>
            <a className="btn btn-ghost min-h-11 text-sm" href={`tel:${r.phone.replace(/\s/g, '')}`}>
              Call
            </a>
            <Link className="btn btn-ghost min-h-11 text-sm" href="/contact">
              All contact details
            </Link>
          </div>
          <table className="mt-10 w-full max-w-md text-sm">
            <caption className="sr-only">Opening hours</caption>
            <tbody>
              {weekRows(r.openingHours).map((d) => (
                <tr key={d.day} className="border-b border-line/70">
                  <th scope="row" className="py-3 text-left font-medium text-sand">
                    {d.name}
                  </th>
                  <td className={`py-3 text-right ${d.label === 'Closed' ? 'text-muted' : ''}`}>{d.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
        <Reveal delay={120} className="min-h-[360px] overflow-hidden rounded-[28px] border border-line">
          <iframe
            title={`Map showing ${r.name}`}
            src={`https://www.google.com/maps?q=${mapQuery}&output=embed`}
            className="map-frame h-full min-h-[360px] w-full grayscale-[0.6] invert-[0.92] hue-rotate-180"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </Reveal>
      </section>
    </>
  );
}
