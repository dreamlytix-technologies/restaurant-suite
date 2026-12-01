import type { Request } from 'express';
import type { RestaurantT } from '../models';
import { authUser } from '../middleware/auth';
import { getRestaurantById, getRestaurantBySlug } from '../services/restaurantSettings';

// Restaurant config changes rarely and is read on almost every request; keep it for a few seconds.
const cache = new Map<string, { r: RestaurantT; at: number }>();
const TTL_MS = 10_000;

async function cached(key: string, load: () => Promise<RestaurantT>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.r;
  const r = await load();
  cache.set(key, { r, at: Date.now() });
  return r;
}

/** Restaurant of the signed-in staff member (tenancy comes from the token, never from the request). */
export const staffRestaurant = (req: Request) => {
  const id = authUser(req).restaurantId;
  return cached(`id:${id}`, () => getRestaurantById(id));
};

export const publicRestaurant = (slug: string) => cached(`slug:${slug.toLowerCase()}`, () => getRestaurantBySlug(slug));

export function invalidateRestaurantCache() {
  cache.clear();
}

export const param = (req: Request, name: string) => String(req.params[name] ?? '');
