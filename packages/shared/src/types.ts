// Wire types returned by the API (JSON-serialised: dates are ISO strings, ids are strings).
import type { ReservationStatus, TableDisplayStatus } from './constants';

export interface OpeningPeriod {
  open: string; // HH:mm
  close: string; // HH:mm
}
export interface OpeningDay {
  day: number; // 0 = Sunday
  closed: boolean;
  periods: OpeningPeriod[];
}

export interface PublicRestaurant {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  logoUrl?: string;
  heroImageUrl?: string;
  cuisine: string[];
  address: { line1: string; line2?: string; city: string; state: string; postalCode: string; country: string };
  geo?: { lat: number; lng: number };
  phone: string;
  email: string;
  whatsapp?: string;
  social?: { instagram?: string; facebook?: string };
  timezone: string;
  currency: string;
  openingHours: OpeningDay[];
  holidays: { date: string; reason?: string }[];
  reservation: { maxGuests: number; maxAdvanceDays: number; durationMinutes: number };
}

export interface PublicMenuItem {
  id: string;
  name: string;
  description: string;
  price: number; // minor units
  imageUrl?: string;
  isVeg: boolean;
  spiceLevel: number;
  isAvailable: boolean;
  isFeatured: boolean;
  tags: string[];
  addOns: { id: string; name: string; price: number }[];
}
export interface PublicMenuCategory {
  id: string;
  name: string;
  description?: string;
  items: PublicMenuItem[];
}

export interface AvailabilityTable {
  id: string;
  number: string;
  capacity: number;
  location: string;
}
export interface AvailabilitySlot {
  time: string;
  startAt: string;
  available: boolean;
  tables: AvailabilityTable[];
}
export interface AvailabilityResponse {
  date: string;
  timezone: string;
  closed: boolean;
  reason?: string;
  slots: AvailabilitySlot[];
}

export interface PublicReservation {
  code: string;
  status: ReservationStatus;
  name: string;
  guests: number;
  date: string;
  time: string;
  startAt: string;
  endAt: string;
  table?: { number: string; location: string };
  specialRequests?: string;
  restaurant: { name: string; phone: string; address: string };
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export type { TableDisplayStatus };
