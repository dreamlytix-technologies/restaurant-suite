'use client';

import { useEffect, useMemo, useState } from 'react';
import type { PublicMenuCategory } from '@restaurant-os/shared/types';
import { DishCard } from './DishCard';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function MenuBrowser({ categories, currency }: { categories: PublicMenuCategory[]; currency: string }) {
  const [vegOnly, setVegOnly] = useState(false);
  const [active, setActive] = useState(categories[0] ? slug(categories[0].name) : '');

  const visible = useMemo(
    () => categories.map((c) => ({ ...c, items: vegOnly ? c.items.filter((i) => i.isVeg) : c.items })).filter((c) => c.items.length > 0),
    [categories, vegOnly],
  );

  // highlight the category currently on screen
  useEffect(() => {
    const sections = visible.map((c) => document.getElementById(slug(c.name))).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: '-30% 0px -60% 0px' },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [visible]);

  // keep the active chip in view on small screens
  useEffect(() => {
    document.getElementById(`chip-${active}`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);

  return (
    <div>
      <div className="sticky top-18 z-30 border-b border-line bg-ink/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-5 sm:px-8">
          <nav aria-label="Menu categories" className="no-scrollbar -mx-1 flex flex-1 gap-1 overflow-x-auto py-3">
            {visible.map((c) => {
              const id = slug(c.name);
              return (
                <a
                  key={c.id}
                  id={`chip-${id}`}
                  href={`#${id}`}
                  aria-current={active === id ? 'true' : undefined}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm transition-colors ${
                    active === id ? 'bg-ivory text-ink' : 'text-sand hover:bg-ink-3 hover:text-ivory'
                  }`}
                >
                  {c.name}
                </a>
              );
            })}
          </nav>
          <label className="flex shrink-0 cursor-pointer items-center gap-3 py-3 text-sm text-sand">
            <span className="hidden sm:inline">Vegetarian only</span>
            <span className="sm:hidden">Veg</span>
            <input type="checkbox" className="peer sr-only" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
            <span
              aria-hidden="true"
              className="relative h-6 w-11 rounded-full bg-ink-3 ring-1 ring-line transition-colors after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-sand after:transition-transform peer-checked:bg-leaf peer-checked:after:translate-x-5 peer-checked:after:bg-ivory peer-focus-visible:outline-2 peer-focus-visible:outline-saffron"
            />
          </label>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        {visible.map((c) => (
          <section key={c.id} id={slug(c.name)} aria-labelledby={`h-${c.id}`} className="scroll-mt-40 pb-16">
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-5">
              <h2 id={`h-${c.id}`} className="display text-4xl sm:text-5xl">
                {c.name}
              </h2>
              {c.description && <p className="text-sand">{c.description}</p>}
            </div>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {c.items.map((item) => (
                <li key={item.id}>
                  <DishCard item={item} currency={currency} />
                </li>
              ))}
            </ul>
          </section>
        ))}
        {visible.length === 0 && <p className="py-20 text-center text-sand">No dishes match this filter.</p>}
      </div>
    </div>
  );
}
