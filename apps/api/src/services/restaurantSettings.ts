import type { OpeningDay, PublicRestaurant } from '@restaurant-os/shared';
import { Restaurant, type RestaurantT } from '../models';
import { notFound } from '../utils/errors';

export interface ReservationSettings {
  slotIntervalMinutes: number;
  durationMinutes: number;
  bufferMinutes: number;
  minAdvanceMinutes: number;
  maxAdvanceDays: number;
  maxGuests: number;
  holdWindowMinutes: number;
  autoConfirm: boolean;
}

/** Fully-defaulted view of a restaurant's booking rules (older documents may miss newer fields). */
export function reservationSettings(r: Pick<RestaurantT, 'reservation'>): ReservationSettings {
  const s = (r.reservation ?? {}) as Partial<ReservationSettings>;
  return {
    slotIntervalMinutes: s.slotIntervalMinutes ?? 30,
    durationMinutes: s.durationMinutes ?? 90,
    bufferMinutes: s.bufferMinutes ?? 15,
    minAdvanceMinutes: s.minAdvanceMinutes ?? 60,
    maxAdvanceDays: s.maxAdvanceDays ?? 3,
    maxGuests: s.maxGuests ?? 12,
    holdWindowMinutes: s.holdWindowMinutes ?? 45,
    autoConfirm: s.autoConfirm ?? true,
  };
}

export async function getRestaurantBySlug(slug: string): Promise<RestaurantT> {
  const r = await Restaurant.findOne({ slug: slug.toLowerCase(), isActive: true }).lean<RestaurantT>();
  if (!r) throw notFound('Restaurant');
  return r;
}

export async function getRestaurantById(id: string): Promise<RestaurantT> {
  const r = await Restaurant.findById(id).lean<RestaurantT>();
  if (!r) throw notFound('Restaurant');
  return r;
}

export function toPublicRestaurant(r: RestaurantT): PublicRestaurant {
  const s = reservationSettings(r);
  return {
    id: r._id.toString(),
    slug: r.slug,
    name: r.name,
    tagline: r.tagline ?? '',
    description: r.description ?? '',
    logoUrl: r.logoUrl ?? undefined,
    heroImageUrl: r.heroImageUrl ?? undefined,
    cuisine: r.cuisine ?? [],
    address: {
      line1: r.address.line1,
      line2: r.address.line2 ?? undefined,
      city: r.address.city,
      state: r.address.state,
      postalCode: r.address.postalCode,
      country: r.address.country ?? 'India',
    },
    geo: r.geo?.lat != null && r.geo?.lng != null ? { lat: r.geo.lat, lng: r.geo.lng } : undefined,
    phone: r.phone,
    email: r.email,
    whatsapp: r.whatsapp ?? undefined,
    social: { instagram: r.social?.instagram ?? undefined, facebook: r.social?.facebook ?? undefined },
    timezone: r.timezone ?? 'Asia/Kolkata',
    currency: r.currency ?? 'INR',
    openingHours: (r.openingHours ?? []) as OpeningDay[],
    holidays: (r.holidays ?? []).map((h) => ({ date: h.date!, reason: h.reason ?? undefined })),
    reservation: { maxGuests: s.maxGuests, maxAdvanceDays: s.maxAdvanceDays, durationMinutes: s.durationMinutes },
  };
}
