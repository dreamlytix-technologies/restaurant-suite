import type { Metadata } from 'next';
import Link from 'next/link';
import { MenuBrowser } from '@/components/MenuBrowser';
import { Unavailable } from '@/components/Unavailable';
import { getMenu, getRestaurant } from '@/lib/data';

export const revalidate = 30;
export const metadata: Metadata = {
  title: 'Menu',
  description: 'Tandoor, curries, dum biryani, breads and desserts — see prices, vegetarian options and today’s availability.',
  alternates: { canonical: '/menu' },
};

export default async function MenuPage() {
  const [r, menu] = await Promise.all([getRestaurant(), getMenu()]);
  if (!r || !menu) return <Unavailable title="The menu is reloading" />;
  return (
    <>
      <section className="grain border-b border-line bg-[radial-gradient(80%_120%_at_50%_0%,rgba(227,166,63,0.16),transparent_60%)] pb-14 pt-36">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <p className="eyebrow">The menu</p>
          <h1 className="display mt-4 text-6xl sm:text-7xl">From the tandoor &amp; the handi</h1>
          <p className="mt-5 max-w-2xl text-lg text-sand">
            Everything is cooked to order. Tell your server about allergies — most dishes can be made milder, or without nuts or dairy.
          </p>
        </div>
      </section>
      <MenuBrowser categories={menu} currency={r.currency} />
      <section className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
        <div className="card flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center">
          <div>
            <h2 className="display text-3xl">Hungry already?</h2>
            <p className="mt-1 text-sand">Book a table and we’ll have the tandoor hot when you arrive.</p>
          </div>
          <Link href="/reserve" className="btn btn-primary">
            Reserve a table
          </Link>
        </div>
      </section>
    </>
  );
}
