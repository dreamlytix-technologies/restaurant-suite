'use client';

import { useEffect, useState } from 'react';
import { THEME_KEY } from '@/lib/theme';

type Mode = 'light' | 'dark';

const current = (): Mode => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function ThemeToggle({ className = '' }: { className?: string }) {
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    setMode(current());
    // follow the device setting until the visitor picks one
    const mq = matchMedia('(prefers-color-scheme: light)');
    const onChange = () => {
      if (localStorage.getItem(THEME_KEY)) return;
      document.documentElement.dataset.theme = mq.matches ? 'light' : 'dark';
      setMode(current());
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggle = () => {
    const next: Mode = current() === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* private mode: still switches for this visit */
    }
    setMode(next);
  };

  const toLight = mode !== 'light';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={toLight ? 'Switch to light theme' : 'Switch to dark theme'}
      title={toLight ? 'Light theme' : 'Dark theme'}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line text-sand transition-colors hover:border-sand hover:text-ivory ${className}`}
    >
      {/* render nothing until mounted so server and client markup match */}
      {mode &&
        (toLight ? (
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4.2" />
            <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.2 14.6A8.4 8.4 0 0 1 9.4 3.8a8.4 8.4 0 1 0 10.8 10.8Z" />
          </svg>
        ))}
    </button>
  );
}
