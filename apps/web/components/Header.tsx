'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/about', label: 'About' },
  { href: '/menu', label: 'Menu' },
  { href: '/contact', label: 'Visit & Contact' },
];

export function Header({ name, phone }: { name: string; phone?: string }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const solid = scrolled || pathname !== '/' || open;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-500 ${
        solid ? 'border-b border-line/70 bg-ink/85 backdrop-blur-xl' : 'theme-dark border-b border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3" aria-label={`${name} home`}>
          <Logo className="h-9 w-9 text-saffron" />
          <span className="display text-2xl tracking-tight">{name}</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {NAV.map((n) => {
            const active = n.href === pathname;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? 'page' : undefined}
                className={`text-sm tracking-wide transition-colors hover:text-ivory ${active ? 'text-ivory' : 'text-sand'}`}
              >
                {n.label}
              </Link>
            );
          })}
          <ThemeToggle />
          <Link href="/reserve" className="btn btn-primary min-h-11 px-5 text-sm">
            Reserve a table
          </Link>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
        <ThemeToggle />
        <button
          type="button"
          className="relative grid h-11 w-11 place-items-center rounded-full border border-line"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={`absolute h-px w-5 bg-ivory transition-transform duration-300 ${open ? 'rotate-45' : '-translate-y-1.5'}`} />
          <span className={`absolute h-px w-5 bg-ivory transition-opacity duration-300 ${open ? 'opacity-0' : ''}`} />
          <span className={`absolute h-px w-5 bg-ivory transition-transform duration-300 ${open ? '-rotate-45' : 'translate-y-1.5'}`} />
        </button>
        </div>
      </div>

      <div
        id="mobile-nav"
        hidden={!open}
        className="h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-line bg-ink px-6 pb-10 pt-8 md:hidden"
      >
        <nav aria-label="Mobile" className="flex flex-col gap-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="display border-b border-line/60 py-4 text-4xl">
              {n.label}
            </Link>
          ))}
        </nav>
        <Link href="/reserve" className="btn btn-primary mt-8 w-full">
          Reserve a table
        </Link>
        {phone && (
          <a href={`tel:${phone.replace(/\s/g, '')}`} className="btn btn-ghost mt-3 w-full">
            Call {phone}
          </a>
        )}
      </div>
    </header>
  );
}
