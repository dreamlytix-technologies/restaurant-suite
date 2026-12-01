'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';

/** Self-service cancellation; the guest proves ownership with the phone number used to book. */
export function CancelReservation({ code }: { code: string }) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function cancel(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/reservations/${code}/cancel`, { method: 'POST', body: JSON.stringify({ phone }) });
      router.replace(`/reservation/${code}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'That phone number doesn’t match this reservation.' : (err as Error).message);
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="mt-6 text-center">
        <button type="button" className="text-sm text-sand underline decoration-line underline-offset-4 hover:text-ivory" onClick={() => setOpen(true)}>
          Cancel this reservation
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={cancel} className="card mx-auto mt-8 max-w-md p-6">
      <h2 className="text-lg font-semibold">Cancel reservation {code}</h2>
      <p className="mt-1 text-sm text-sand">Enter the mobile number you booked with to confirm.</p>
      <label htmlFor={id} className="mt-5 block text-sm font-medium">
        Mobile number
      </label>
      <input id={id} type="tel" autoComplete="tel" inputMode="tel" required className="field mt-2" value={phone} onChange={(e) => setPhone(e.target.value)} />
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-6 flex gap-3">
        <button type="submit" disabled={busy || phone.length < 8} className="btn flex-1 bg-danger text-ink hover:bg-danger/90 disabled:opacity-50">
          {busy ? 'Cancelling…' : 'Yes, cancel'}
        </button>
        <button type="button" className="btn btn-ghost flex-1" onClick={() => setOpen(false)}>
          Keep it
        </button>
      </div>
    </form>
  );
}
