import Image from 'next/image';
import type { PublicMenuItem } from '@restaurant-os/shared/types';
import { formatMoney } from '@/lib/format';

export function VegMark({ veg }: { veg: boolean }) {
  // the standard Indian food-label square: green dot = vegetarian, brown triangle = non-vegetarian
  return (
    <span
      role="img"
      aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'}
      title={veg ? 'Vegetarian' : 'Non-vegetarian'}
      className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border ${veg ? 'border-leaf' : 'border-ember'}`}
    >
      {veg ? (
        <span className="h-2 w-2 rounded-full bg-leaf" />
      ) : (
        <span className="h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-ember" />
      )}
    </span>
  );
}

export function Spice({ level }: { level: number }) {
  if (!level) return null;
  return (
    <span className="text-xs tracking-widest text-ember" aria-label={`Spice level ${level} of 3`} title={`Spice ${level}/3`}>
      {'●'.repeat(level)}
      <span className="text-line">{'●'.repeat(3 - level)}</span>
    </span>
  );
}

export function DishImage({ src, alt, sizes, priority }: { src?: string; alt: string; sizes: string; priority?: boolean }) {
  if (!src) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_30%_20%,#3a2a1a,transparent_60%),linear-gradient(135deg,#231b14,#15110d)]">
        <span className="display text-5xl text-saffron/40" aria-hidden="true">
          {alt.charAt(0)}
        </span>
      </div>
    );
  }
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover transition-transform duration-700 group-hover:scale-[1.04]" />;
}

export function DishCard({ item, currency }: { item: PublicMenuItem; currency: string }) {
  return (
    <article className={`group card flex h-full flex-col overflow-hidden ${item.isAvailable ? '' : 'opacity-60'}`}>
      <div className="relative aspect-[4/3] overflow-hidden">
        <DishImage src={item.imageUrl} alt={item.name} sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw" />
        {!item.isAvailable && (
          <span className="absolute left-4 top-4 rounded-full bg-ink/85 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-sand backdrop-blur">
            Sold out today
          </span>
        )}
        {item.isFeatured && item.isAvailable && (
          <span className="absolute left-4 top-4 rounded-full bg-saffron px-3 py-1 text-xs font-semibold uppercase tracking-wider text-ink">
            Signature
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-4">
          <h3 className="flex items-center gap-2.5 text-lg font-semibold leading-snug">
            <VegMark veg={item.isVeg} />
            {item.name}
          </h3>
          <p className="shrink-0 font-semibold text-saffron">{formatMoney(item.price, currency)}</p>
        </div>
        <p className="text-sm leading-relaxed text-sand">{item.description}</p>
        <div className="mt-auto flex items-center gap-3 pt-1">
          <Spice level={item.spiceLevel} />
          {item.addOns.length > 0 && <span className="text-xs text-muted">Add-ons available</span>}
        </div>
      </div>
    </article>
  );
}
