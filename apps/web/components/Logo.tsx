/** Mark: a flame rising from a saffron crocus — drawn, not a stock icon. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="19" stroke="currentColor" strokeOpacity="0.45" />
      <path
        d="M20 8c3.6 4.2 6.4 7.7 6.4 12.1A6.4 6.4 0 0 1 20 26.5a6.4 6.4 0 0 1-6.4-6.4c0-2.4 1-4.3 2.6-6.1.3 2 1.3 3.4 2.7 4.1-.6-3.6.3-6.9 1.1-10.1Z"
        fill="currentColor"
      />
      <path d="M13 30.5h14" stroke="currentColor" strokeLinecap="round" strokeOpacity="0.7" />
    </svg>
  );
}
