import { Router } from 'express';
import { z } from 'zod';
import { objectId } from '@restaurant-os/shared';
import { requirePermission } from '../middleware/auth';
import { MenuCategory, MenuItem, type MenuItemT } from '../models';
import { emitToRestaurant } from '../realtime/io';
import { audit } from '../services/audit';
import { notFound } from '../utils/errors';
import { parse } from '../utils/validate';
import { param, staffRestaurant } from './context';
import { toPublicMenuItem } from './public.routes';

export const menuRouter = Router();

const categoryBody = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  isActive: z.boolean().optional(),
});

const itemBody = z.object({
  categoryId: objectId,
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional(),
  price: z.number().int().min(0).max(10_000_000), // minor units
  imageUrl: z.string().url().max(1000).optional(),
  isVeg: z.boolean().optional(),
  spiceLevel: z.number().int().min(0).max(3).optional(),
  isAvailable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  tags: z.array(z.string().trim().max(30)).max(10).optional(),
  prepMinutes: z.number().int().min(0).max(240).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  addOns: z
    .array(z.object({ name: z.string().trim().min(1).max(60), price: z.number().int().min(0), isActive: z.boolean().optional() }))
    .max(20)
    .optional(),
});

/** Full menu for the staff app (includes unavailable items and categories, plus internal fields). */
menuRouter.get('/', requirePermission('menu:read'), async (req, res) => {
  const r = await staffRestaurant(req);
  const [categories, items] = await Promise.all([
    MenuCategory.find({ restaurantId: r._id }).sort({ sortOrder: 1, name: 1 }).lean(),
    MenuItem.find({ restaurantId: r._id, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean<MenuItemT[]>(),
  ]);
  res.json({
    categories: categories.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      description: c.description,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
      items: items
        .filter((i) => i.categoryId.equals(c._id))
        .map((i) => ({ ...toPublicMenuItem(i), categoryId: c._id.toString(), prepMinutes: i.prepMinutes, sortOrder: i.sortOrder })),
    })),
  });
});

const changed = (rid: string) => emitToRestaurant(rid, 'dashboard.invalidate', { scope: 'menu' });

menuRouter.post('/categories', requirePermission('menu:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(categoryBody, req.body);
  const c = await MenuCategory.create({ ...body, restaurantId: r._id });
  audit(req, { action: 'menu.category.create', entity: 'menu_category', entityId: c._id.toString() });
  changed(r._id.toString());
  res.status(201).json(c);
});

menuRouter.patch('/categories/:id', requirePermission('menu:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(categoryBody.partial(), req.body);
  const c = await MenuCategory.findOneAndUpdate({ _id: param(req, 'id'), restaurantId: r._id }, { $set: body }, { new: true });
  if (!c) throw notFound('Category');
  audit(req, { action: 'menu.category.update', entity: 'menu_category', entityId: c._id.toString(), meta: body });
  changed(r._id.toString());
  res.json(c);
});

menuRouter.post('/items', requirePermission('menu:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(itemBody, req.body);
  if (!(await MenuCategory.exists({ _id: body.categoryId, restaurantId: r._id }))) throw notFound('Category');
  const item = await MenuItem.create({ ...body, restaurantId: r._id });
  audit(req, { action: 'menu.item.create', entity: 'menu_item', entityId: item._id.toString() });
  changed(r._id.toString());
  res.status(201).json(toPublicMenuItem(item.toObject() as MenuItemT));
});

menuRouter.patch('/items/:id', requirePermission('menu:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const body = parse(itemBody.partial(), req.body);
  if (body.categoryId && !(await MenuCategory.exists({ _id: body.categoryId, restaurantId: r._id }))) throw notFound('Category');
  const item = await MenuItem.findOneAndUpdate({ _id: param(req, 'id'), restaurantId: r._id }, { $set: body }, { new: true, runValidators: true }).lean<MenuItemT>();
  if (!item) throw notFound('Menu item');
  audit(req, { action: 'menu.item.update', entity: 'menu_item', entityId: item._id.toString(), meta: { fields: Object.keys(body) } });
  changed(r._id.toString());
  res.json(toPublicMenuItem(item));
});

/** Kitchen can mark an item sold-out without full menu rights. */
menuRouter.patch('/items/:id/availability', requirePermission('menu:availability'), async (req, res) => {
  const r = await staffRestaurant(req);
  const { isAvailable } = parse(z.object({ isAvailable: z.boolean() }), req.body);
  const item = await MenuItem.findOneAndUpdate({ _id: param(req, 'id'), restaurantId: r._id }, { $set: { isAvailable } }, { new: true }).lean<MenuItemT>();
  if (!item) throw notFound('Menu item');
  audit(req, { action: 'menu.item.availability', entity: 'menu_item', entityId: item._id.toString(), meta: { isAvailable } });
  changed(r._id.toString());
  res.json(toPublicMenuItem(item));
});

/** Soft delete keeps old orders' item references valid. */
menuRouter.delete('/items/:id', requirePermission('menu:manage'), async (req, res) => {
  const r = await staffRestaurant(req);
  const ok = await MenuItem.updateOne({ _id: param(req, 'id'), restaurantId: r._id }, { $set: { isActive: false, isAvailable: false } });
  if (!ok.matchedCount) throw notFound('Menu item');
  audit(req, { action: 'menu.item.delete', entity: 'menu_item', entityId: param(req, 'id') });
  changed(r._id.toString());
  res.status(204).end();
});
