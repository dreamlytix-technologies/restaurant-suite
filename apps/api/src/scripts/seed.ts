/**
 * Idempotent demo seed: restaurant profile, floor plan, menu and the first admin account.
 * Optional password admin from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD — nothing is hard-coded.
 * SEED_DEMO_STAFF=1 adds the demo team (OTP sign-in by mobile number) used by the staff app.
 * Usage: npm run seed   (re-running updates the demo records instead of duplicating them)
 */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { passwordPolicy } from '@restaurant-os/shared';
import { env } from '../config/env';
import { connectDb } from '../db/connect';
import { MenuCategory, MenuItem, Restaurant, Table, User } from '../models';
import { hashPassword } from '../services/auth';
import { demoStaff, img, menu, restaurant, rupees, tables } from './seed-data';

async function main() {
  const e = env();
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const pw = passwordPolicy.safeParse(adminPassword);
    if (!pw.success) throw new Error(`SEED_ADMIN_PASSWORD: ${pw.error.issues[0]?.message}`);
  }
  const withDemoStaff = process.env.SEED_DEMO_STAFF === '1';
  if (!adminEmail && !withDemoStaff) throw new Error('Set SEED_ADMIN_EMAIL + SEED_ADMIN_PASSWORD or SEED_DEMO_STAFF=1 in apps/api/.env first');

  await connectDb(e.MONGODB_URI);
  const r = await Restaurant.findOneAndUpdate({ slug: restaurant.slug }, { $set: restaurant }, { upsert: true, new: true });
  console.log(`restaurant  ${r.name} (${r._id})`);

  for (const t of tables) {
    await Table.updateOne({ restaurantId: r._id, number: t.number }, { $set: { ...t, restaurantId: r._id, isActive: true } }, { upsert: true });
  }
  console.log(`tables      ${tables.length}`);

  let count = 0;
  for (const [ci, c] of menu.entries()) {
    const cat = await MenuCategory.findOneAndUpdate(
      { restaurantId: r._id, name: c.name },
      { $set: { description: c.description, sortOrder: ci, isActive: true } },
      { upsert: true, new: true },
    );
    for (const [ii, it] of c.items.entries()) {
      await MenuItem.updateOne(
        { restaurantId: r._id, name: it.name },
        {
          $set: {
            categoryId: cat._id,
            description: it.description,
            price: rupees(it.price),
            imageUrl: it.image ? img(it.image) : undefined,
            isVeg: it.isVeg,
            spiceLevel: it.spice ?? 0,
            isFeatured: !!it.featured,
            isAvailable: true,
            isActive: true,
            tags: it.tags ?? [],
            sortOrder: ii,
            addOns: (it.addOns ?? []).map((a) => ({ name: a.name, price: rupees(a.price), isActive: true })),
          },
        },
        { upsert: true },
      );
      count++;
    }
  }
  console.log(`menu items  ${count}`);

  if (adminEmail && adminPassword) {
    const existing = await User.findOne({ email: adminEmail });
    if (existing) {
      console.log(`admin       ${adminEmail} already exists (password unchanged)`);
    } else {
      await User.create({ restaurantId: r._id, name: 'Owner', email: adminEmail, role: 'admin', passwordHash: await hashPassword(adminPassword) });
      console.log(`admin       ${adminEmail} created`);
    }
  }

  if (withDemoStaff) {
    for (const s of demoStaff) {
      const found = await User.findOne({ $or: [{ phone: s.phone }, { email: s.email }] });
      if (found) {
        await User.updateOne({ _id: found._id }, { $set: { name: s.name, role: s.role, phone: s.phone, isActive: s.isActive } });
      } else {
        // OTP-only accounts: the password is random and never shown
        await User.create({ restaurantId: r._id, ...s, passwordHash: await hashPassword(randomBytes(24).toString('base64url')) });
      }
    }
    console.log(`staff       ${demoStaff.length} demo accounts (sign in by OTP)`);
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err instanceof Error ? err.message : err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
