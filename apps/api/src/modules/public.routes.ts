// Customer-facing endpoints used by the website. No authentication; nothing internal is exposed.
import { Router } from 'express';
import {
  availabilityQuerySchema,
  cancelReservationSchema,
  contactSchema,
  publicReservationSchema,
  type PublicMenuCategory,
} from '@restaurant-os/shared';
import { z } from 'zod';
import { publicWriteLimiter } from '../middleware/rateLimit';
import { ContactMessage, MenuCategory, MenuItem, Reservation, Table, type MenuItemT, type ReservationT, type TableT } from '../models';
import { notifyStaff } from '../services/notifications';
import { toPublicRestaurant } from '../services/restaurantSettings';
import { cancelByCustomer, createReservation, getAvailability, toPublicReservation } from '../services/reservations';
import { notFound } from '../utils/errors';
import { parse } from '../utils/validate';
import { param, publicRestaurant } from './context';

export const publicRouter = Router();

export function toPublicMenuItem(m: MenuItemT) {
  return {
    id: m._id.toString(),
    name: m.name,
    description: m.description ?? '',
    price: m.price,
    imageUrl: m.imageUrl ?? undefined,
    isVeg: !!m.isVeg,
    spiceLevel: m.spiceLevel ?? 0,
    isAvailable: !!m.isAvailable,
    isFeatured: !!m.isFeatured,
    tags: m.tags ?? [],
    addOns: (m.addOns ?? [])
      .filter((a) => a.isActive !== false)
      .map((a) => ({ id: (a as { _id?: { toString(): string } })._id?.toString() ?? '', name: a.name ?? '', price: a.price ?? 0 })),
  };
}

publicRouter.get('/restaurants/:slug', async (req, res) => {
  const r = await publicRestaurant(param(req, 'slug'));
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json(toPublicRestaurant(r));
});

publicRouter.get('/restaurants/:slug/menu', async (req, res) => {
  const r = await publicRestaurant(param(req, 'slug'));
  const [categories, items] = await Promise.all([
    MenuCategory.find({ restaurantId: r._id, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    MenuItem.find({ restaurantId: r._id, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean<MenuItemT[]>(),
  ]);
  const menu: PublicMenuCategory[] = categories
    .map((c) => ({
      id: c._id.toString(),
      name: c.name,
      description: c.description ?? undefined,
      items: items.filter((i) => i.categoryId.equals(c._id)).map(toPublicMenuItem),
    }))
    .filter((c) => c.items.length > 0);
  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  res.json({ categories: menu });
});

publicRouter.get('/restaurants/:slug/availability', async (req, res) => {
  const r = await publicRestaurant(param(req, 'slug'));
  const q = parse(availabilityQuerySchema, req.query);
  res.set('Cache-Control', 'no-store');
  res.json(await getAvailability(r, q.date, q.guests));
});

publicRouter.post('/restaurants/:slug/reservations', publicWriteLimiter, async (req, res) => {
  const r = await publicRestaurant(param(req, 'slug'));
  const input = parse(publicReservationSchema, req.body);
  const { reservation, table } = await createReservation(r, input, { source: 'website' });
  res.status(201).json(toPublicReservation(reservation, r, table));
});

publicRouter.get('/restaurants/:slug/reservations/:code', async (req, res) => {
  const r = await publicRestaurant(param(req, 'slug'));
  const code = parse(z.string().regex(/^RSV-[A-Z0-9]{6}$/i), param(req, 'code')).toUpperCase();
  const reservation = await Reservation.findOne({ restaurantId: r._id, code }).lean<ReservationT>();
  if (!reservation) throw notFound('Reservation');
  const table = await Table.findById(reservation.tableId).lean<TableT>();
  res.set('Cache-Control', 'no-store');
  res.json(toPublicReservation(reservation, r, table));
});

publicRouter.post('/restaurants/:slug/reservations/:code/cancel', publicWriteLimiter, async (req, res) => {
  const r = await publicRestaurant(param(req, 'slug'));
  const { phone } = parse(cancelReservationSchema, req.body);
  const updated = await cancelByCustomer(r, param(req, 'code'), phone);
  res.json(toPublicReservation(updated, r));
});

publicRouter.post('/restaurants/:slug/contact', publicWriteLimiter, async (req, res) => {
  const r = await publicRestaurant(param(req, 'slug'));
  const input = parse(contactSchema, req.body);
  await ContactMessage.create({ restaurantId: r._id, name: input.name, email: input.email, phone: input.phone, message: input.message, ip: req.ip });
  void notifyStaff({
    restaurantId: r._id.toString(),
    type: 'contact.new',
    title: `Message from ${input.name}`,
    body: input.message.slice(0, 140),
    roles: ['admin', 'manager'],
  });
  res.status(201).json({ ok: true });
});
