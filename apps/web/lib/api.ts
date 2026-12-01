// Browser-side client for the public API (same-origin route handler under app/api/v1/public).
// Server components load data through lib/data.ts instead.
export const RESTAURANT_SLUG = process.env.NEXT_PUBLIC_RESTAURANT_SLUG ?? 'saffron-ember';
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
/** UI phase: the site runs on built-in demo data until DATA_SOURCE=api. Server-only value. */
export const USE_MOCK = (process.env.DATA_SOURCE ?? 'mock') !== 'api';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit, origin = ''): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${origin}/api/v1/public/restaurants/${RESTAURANT_SLUG}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'We could not reach the restaurant right now. Please check your connection and try again.');
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error ?? {};
    throw new ApiError(res.status, e.code ?? 'ERROR', e.message ?? 'Something went wrong. Please try again.', e.details);
  }
  return body as T;
}
