'use client';

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="mx-auto flex min-h-[80svh] max-w-xl flex-col items-center justify-center px-6 pt-24 text-center">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="display mt-4 text-5xl">Let’s try that again</h1>
      <p className="mt-4 text-sand">A temporary problem stopped this page from loading.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-8">Reload</button>
    </section>
  );
}
