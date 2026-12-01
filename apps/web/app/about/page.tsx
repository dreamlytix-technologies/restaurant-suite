import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Reveal } from '@/components/Reveal';
import { Unavailable } from '@/components/Unavailable';
import { getRestaurant } from '@/lib/data';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'About us',
  description: 'Our story, our kitchen and what to expect when you visit.',
  alternates: { canonical: '/about' },
};

const KITCHEN_IMAGE = 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=1400&q=75';
const ROOM_IMAGE = 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1400&q=75';

const MILESTONES = [
  ['2014', 'A 24-seat room', 'We open on Lake View Road with one tandoor, eight tables and a menu that fits on a card.'],
  ['2017', 'The dum handi', 'Biryani moves to sealed clay pots, cooked slowly over coals. It becomes our most-ordered dish.'],
  ['2021', 'A bigger room', 'We take the floor upstairs: a private dining room, a window counter and a proper bar.'],
  ['Today', 'Still from scratch', 'Every masala is still ground each morning, and the tandoor is still lit by noon.'],
] as const;

const VALUES = [
  ['Fire first', 'Charcoal, tandoor and slow dum. Flame gives our food its depth, so we never rush it.'],
  ['Ground daily', 'Whole spices are roasted and ground every morning. Nothing comes out of a packet.'],
  ['Local and seasonal', 'Fish from Gariahat market, greens from farms in the Sundarbans fringe, and a menu that changes with them.'],
  ['Generous, not fussy', 'Food is served to share. Ask for more gravy, a milder curry or extra rotis; we are happy to help.'],
] as const;

const GOOD_TO_KNOW = [
  ['Dress code', 'Smart casual. Come as you are.'],
  ['Children', 'Welcome at all times. High chairs and a small kids’ menu are available.'],
  ['Dietary needs', 'Plenty of vegetarian dishes; vegan and gluten-free options too. Tell us about allergies when you book.'],
  ['Parking', 'Valet parking from 7 PM. Street parking on Lake View Road at lunch.'],
  ['Accessibility', 'Step-free entrance and an accessible washroom on the ground floor.'],
  ['Groups & events', 'Private room for up to 24 guests. Call us for set menus and celebrations.'],
] as const;

export default async function AboutPage() {
  const r = await getRestaurant();
  if (!r) return <Unavailable />;

  return (
    <>
      {/* --------------------------------------------------------------- intro */}
      <section className="mx-auto max-w-7xl px-5 pb-16 pt-32 sm:px-8 sm:pt-40">
        <p className="eyebrow">About us</p>
        <h1 className="display mt-4 max-w-4xl text-6xl sm:text-7xl">A neighbourhood kitchen built around a fire.</h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-sand">{r.description}</p>
      </section>

      {/* --------------------------------------------------------------- story */}
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-24 sm:px-8 md:grid-cols-2">
        <Reveal className="relative aspect-[4/5] overflow-hidden rounded-[28px]">
          <Image src={KITCHEN_IMAGE} alt="Chefs at work in the open kitchen" fill sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" />
        </Reveal>
        <Reveal delay={120}>
          <p className="eyebrow">Our story</p>
          <h2 className="display mt-4 text-5xl">Home recipes, cooked the slow way.</h2>
          <div className="mt-6 space-y-4 text-lg leading-relaxed text-sand">
            <p>
              {r.name} started with family recipes from Lucknow, Amritsar and Kolkata, and one simple rule: if it was cooked over a fire at home, we cook it
              over a fire here.
            </p>
            <p>
              Our head chef, <span className="text-ivory">Arjun Mehra</span>, trained in the kitchens of Old Delhi before coming home to Kolkata. His team of
              eighteen still makes every gravy, bread and chutney from scratch, every day.
            </p>
          </div>
          <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-8">
            {[
              ['2014', 'since'],
              ['120', 'seats'],
              ['18', 'cooks'],
            ].map(([k, v]) => (
              <div key={v}>
                <dt className="display text-4xl text-saffron">{k}</dt>
                <dd className="mt-1 text-xs uppercase tracking-wider text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </section>

      {/* ---------------------------------------------------------- milestones */}
      <section className="border-y border-line bg-ink-2/60 py-24" aria-labelledby="journey">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <p className="eyebrow">Our journey</p>
          <h2 id="journey" className="display mt-4 text-5xl">
            Ten years by the tandoor
          </h2>
          <ol className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {MILESTONES.map(([year, title, text], i) => (
              <Reveal as="li" key={year} delay={i * 90} className="border-t border-saffron/60 pt-6">
                <p className="display text-4xl text-saffron">{year}</p>
                <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                <p className="mt-2 leading-relaxed text-sand">{text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* -------------------------------------------------------------- values */}
      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 md:grid-cols-[1fr_1.4fr]">
        <Reveal>
          <p className="eyebrow">What we believe</p>
          <h2 className="display mt-4 text-5xl">How we cook</h2>
          <div className="relative mt-10 hidden aspect-[4/3] overflow-hidden rounded-[28px] md:block">
            <Image src={ROOM_IMAGE} alt="The candle-lit dining room" fill sizes="35vw" className="object-cover" />
          </div>
        </Reveal>
        <ul className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {VALUES.map(([title, text], i) => (
            <Reveal as="li" key={title} delay={(i % 2) * 90}>
              <span className="display text-2xl text-saffron">0{i + 1}</span>
              <h3 className="mt-2 text-xl font-semibold">{title}</h3>
              <p className="mt-2 leading-relaxed text-sand">{text}</p>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* -------------------------------------------------------- good to know */}
      <section className="border-t border-line py-24" aria-labelledby="good-to-know">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <p className="eyebrow">Plan your visit</p>
          <h2 id="good-to-know" className="display mt-4 text-5xl">
            Good to know
          </h2>
          <dl className="mt-12 grid gap-px overflow-hidden rounded-[24px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {GOOD_TO_KNOW.map(([k, v]) => (
              <div key={k} className="bg-ink p-6">
                <dt className="font-semibold">{k}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-sand">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-14 flex flex-wrap gap-3">
            <Link href="/reserve" className="btn btn-primary">
              Reserve a table <span aria-hidden="true">→</span>
            </Link>
            <Link href="/menu" className="btn btn-ghost">
              See the menu
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
