import { Router } from 'express';
import { z } from 'zod';
import { hhmm, isoDate } from '@restaurant-os/shared';
import { requirePermission } from '../middleware/auth';
import { Restaurant, type RestaurantT } from '../models';
import { audit } from '../services/audit';
import { hhmmToMinutes, SLOT_MINUTES } from '../utils/time';
import { parse } from '../utils/validate';
import { invalidateRestaurantCache, staffRestaurant } from './context';

export const restaurantRouter = Router();

const period = z
  .object({ open: hhmm, close: hhmm })
  .refine((p) => hhmmToMinutes(p.close) > hhmmToMinutes(p.open), 'Closing time must be after opening time')
  .refine((p) => hhmmToMinutes(p.open) % SLOT_MINUTES === 0 && hhmmToMinutes(p.close) % SLOT_MINUTES === 0, `Use ${SLOT_MINUTES}-minute steps`);

const updateSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    tagline: z.string().trim().max(200),
    description: z.string().trim().max(4000),
    logoUrl: z.string().url().max(1000).or(z.literal('')),
    heroImageUrl: z.string().url().max(1000).or(z.literal('')),
    cuisine: z.array(z.string().trim().max(40)).max(20),
    address: z.object({
      line1: z.string().trim().min(3).max(200),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      postalCode: z.string().trim().min(3).max(12),
      country: z.string().trim().min(2).max(80),
    }),
    geo: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
    phone: z.string().trim().min(6).max(20),
    email: z.string().trim().email(),
    whatsapp: z.string().trim().max(20),
    social: z.object({ instagram: z.string().url().optional(), facebook: z.string().url().optional() }),
    taxRateBps: z.number().int().min(0).max(5000),
    maxDiscountPercent: z.number().min(0).max(100),
    openingHours: z
      .array(z.object({ day: z.number().int().min(0).max(6), closed: z.boolean(), periods: z.array(period).max(4) }))
      .length(7),
    holidays: z.array(z.object({ date: isoDate, reason: z.string().trim().max(120).optional() })).max(366),
    reservation: z
      .object({
        slotIntervalMinutes: z.number().int().refine((v) => [15, 30, 45, 60].includes(v), 'Use 15, 30, 45 or 60'),
        durationMinutes: z.number().int().min(30).max(360).multipleOf(SLOT_MINUTES),
        bufferMinutes: z.number().int().min(0).max(120).multipleOf(SLOT_MINUTES),
        minAdvanceMinutes: z.number().int().min(0).max(10080),
        maxAdvanceDays: z.number().int().min(1).max(365),
        maxGuests: z.number().int().min(1).max(50),
        holdWindowMinutes: z.number().int().min(0).max(240),
        autoConfirm: z.boolean(),
      })
      .partial(),
  })
  .partial();

restaurantRouter.get('/', requirePermission('restaurant:read'), async (req, res) => {
  res.json(await staffRestaurant(req));
});

restaurantRouter.patch('/', requirePermission('restaurant:update'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(updateSchema, req.body);
  const { reservation, ...rest } = body;
  const set: Record<string, unknown> = { ...rest };
  // merge booking rules field-by-field so a partial update never wipes the others
  for (const [k, v] of Object.entries(reservation ?? {})) set[`reservation.${k}`] = v;
  const updated = await Restaurant.findByIdAndUpdate(r._id, { $set: set }, { new: true, runValidators: true }).lean<RestaurantT>();
  invalidateRestaurantCache();
  audit(req, { action: 'restaurant.update', entity: 'restaurant', entityId: r._id.toString(), meta: { fields: Object.keys(set) } });
  res.json(updated);
});
