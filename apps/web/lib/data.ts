// Server-side data loaders for pages. Mock mode reads the in-memory demo store directly;
// API mode calls the backend (cached and revalidated in the background).
import type { PublicMenuCategory, PublicReservation, PublicRestaurant } from '@restaurant-os/shared/types';
import { ApiError, USE_MOCK, apiFetch } from './api';

const API_ORIGIN = process.env.API_ORIGIN ?? 'http://localhost:4000';
const fromApi = <T>(path: string, init: RequestInit & { next?: { revalidate?: number; tags?: string[] } }) =>
  apiFetch<T>(path, init, API_ORIGIN);

/** Returns null when the backend is unreachable, so pages render a graceful fallback instead of crashing. */
export async function getRestaurant(): Promise<PublicRestaurant | null> {
  if (USE_MOCK) return (await import('./mock/store')).restaurant;
  try {
    return await fromApi<PublicRestaurant>('', { next: { revalidate: 60, tags: ['restaurant'] } });
  } catch {
    return null;
  }
}

export async function getMenu(): Promise<PublicMenuCategory[] | null> {
  if (USE_MOCK) return (await import('./mock/store')).menu;
  try {
    return (await fromApi<{ categories: PublicMenuCategory[] }>('/menu', { next: { revalidate: 30, tags: ['menu'] } })).categories;
  } catch {
    return null;
  }
}

export async function getReservation(code: string): Promise<PublicReservation | null> {
  if (USE_MOCK) return (await import('./mock/store')).getReservation(code);
  try {
    return await fromApi<PublicReservation>(`/reservations/${encodeURIComponent(code)}`, { cache: 'no-store' });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}
