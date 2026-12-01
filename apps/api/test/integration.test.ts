/**
 * Integration tests against a real MongoDB (Atlas). They run only when MONGODB_URI_TEST is set and use a
 * throw-away database that is dropped afterwards. Transactions need a replica set, which Atlas always is.
 *
 *   MONGODB_URI_TEST="mongodb+srv://…" npm test -w @restaurant-os/api
 */
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setEnvForTests } from '../src/config/env';
import { connectDb } from '../src/db/connect';
import { MenuCategory, MenuItem, Restaurant, Table, TableSlotLock, User, type RestaurantT } from '../src/models';
import { hashPassword } from '../src/services/auth';
import { createReservation } from '../src/services/reservations';
import { todayIn } from '../src/utils/time';

const uri = process.env.MONGODB_URI_TEST;
const suite = uri ? describe : describe.skip;
const dbName = `restaurant_os_test_${Date.now().toString(36)}`;
const PASSWORD = 'Test-Password-123';

let restaurant: RestaurantT;
let app: ReturnType<typeof import('../src/app').createApp>;

/** A date ~10 days out that is open (the fixture opens every day). */
const bookingDate = () => {
  const d = new Date(Date.now() + 10 * 86_400_000);
  return todayIn('Asia/Kolkata', d);
};

suite('integration (MongoDB)', () => {
  beforeAll(async () => {
    setEnvForTests({ NODE_ENV: 'test', MONGODB_URI: uri!, JWT_ACCESS_SECRET: randomUUID() + randomUUID() });
    await connectDb(uri!, dbName);
    const { createApp } = await import('../src/app');
    app = createApp();

    const everyDay = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, closed: false, periods: [{ open: '12:00', close: '23:00' }] }));
    restaurant = (
      await Restaurant.create({
        slug: 'test-house',
        name: 'Test House',
        address: { line1: '1 Test St', city: 'Kolkata', state: 'WB', postalCode: '700001' },
        phone: '+910000000000',
        email: 'test@example.com',
        openingHours: everyDay,
      })
    ).toObject() as RestaurantT;
    await Table.create([
      { restaurantId: restaurant._id, number: 'T01', capacity: 4 },
      { restaurantId: restaurant._id, number: 'T02', capacity: 4 },
      { restaurantId: restaurant._id, number: 'T03', capacity: 4 },
    ]);
    const cat = await MenuCategory.create({ restaurantId: restaurant._id, name: 'Mains' });
    await MenuItem.create({ restaurantId: restaurant._id, categoryId: cat._id, name: 'Chicken Biryani', price: 32500 });
    const hash = await hashPassword(PASSWORD);
    await User.create([
      { restaurantId: restaurant._id, name: 'Manager', email: 'manager@test.dev', role: 'manager', passwordHash: hash },
      { restaurantId: restaurant._id, name: 'Waiter', email: 'waiter@test.dev', role: 'waiter', passwordHash: hash },
      { restaurantId: restaurant._id, name: 'Chef', email: 'chef@test.dev', role: 'kitchen', passwordHash: hash },
    ]);
  });

  afterAll(async () => {
    await mongoose.connection.db?.dropDatabase();
    await mongoose.disconnect();
  });

  const guest = (i: number) => ({ name: `Guest ${i}`, phone: `+9190000${String(10000 + i).slice(-5)}`, email: `g${i}@example.com` });

  it('lets exactly one of 20 simultaneous requests book the same table and time', async () => {
    const table = await Table.findOne({ restaurantId: restaurant._id, number: 'T01' }).lean();
    const date = bookingDate();
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        createReservation(restaurant, { date, time: '19:00', guests: 2, tableId: table!._id.toString(), ...guest(i) }, { source: 'website' }),
      ),
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed.every((f) => f.reason?.code === 'SLOT_UNAVAILABLE')).toBe(true);
    // 90 min stay + 15 min buffer = 7 slots, all owned by the single winner
    expect(await TableSlotLock.countDocuments({ tableId: table!._id })).toBe(7);
  });

  it('fills every table but never over-books when "any table" requests race', async () => {
    const date = bookingDate();
    const results = await Promise.allSettled(
      Array.from({ length: 9 }, (_, i) => createReservation(restaurant, { date, time: '13:00', guests: 2, ...guest(100 + i) }, { source: 'website' })),
    );
    const ok = results.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<Awaited<ReturnType<typeof createReservation>>>[];
    expect(ok).toHaveLength(3);
    expect(new Set(ok.map((o) => o.value.table.number)).size).toBe(3);
  });

  it('blocks overlapping bookings, including the turnover buffer', async () => {
    const date = bookingDate();
    const t2 = await Table.findOne({ restaurantId: restaurant._id, number: 'T02' }).lean();
    const id = t2!._id.toString();
    await createReservation(restaurant, { date, time: '20:00', guests: 2, tableId: id, ...guest(200) }, { source: 'website' });
    await expect(
      createReservation(restaurant, { date, time: '21:00', guests: 2, tableId: id, ...guest(201) }, { source: 'website' }),
    ).rejects.toMatchObject({ code: 'SLOT_UNAVAILABLE' });
    // 20:00 + 90m + 15m buffer = 21:45 → next free start
    await expect(
      createReservation(restaurant, { date, time: '21:30', guests: 2, tableId: id, ...guest(202) }, { source: 'website' }),
    ).rejects.toMatchObject({ code: 'SLOT_UNAVAILABLE' });
  });

  it('rejects the same guest booking twice for the same time', async () => {
    const date = bookingDate();
    await createReservation(restaurant, { date, time: '16:00', guests: 2, ...guest(300) }, { source: 'website' });
    await expect(createReservation(restaurant, { date, time: '16:30', guests: 2, ...guest(300) }, { source: 'website' })).rejects.toMatchObject({
      code: 'DUPLICATE_RESERVATION',
    });
  });

  // ------------------------------------------------------------------ HTTP API
  const login = async (email: string) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  };

  it('protects staff APIs and enforces roles', async () => {
    expect((await request(app).get('/api/v1/tables')).status).toBe(401);
    expect((await request(app).get('/api/v1/tables').set('Authorization', 'Bearer forged.token.value')).status).toBe(401);
    const waiter = await login('waiter@test.dev');
    expect((await request(app).get('/api/v1/tables').set('Authorization', `Bearer ${waiter}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/staff').set('Authorization', `Bearer ${waiter}`)).status).toBe(403);
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'waiter@test.dev', password: 'wrong' })).status).toBe(401);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const first = await request(app).post('/api/v1/auth/login').send({ email: 'manager@test.dev', password: PASSWORD });
    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first.body.refreshToken });
    expect(rotated.status).toBe(200);
    const reuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first.body.refreshToken });
    expect(reuse.status).toBe(401);
    const afterReuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rotated.body.refreshToken });
    expect(afterReuse.status).toBe(401);
  });

  it('runs the full order → kitchen → bill → payment → table flow', async () => {
    const waiter = await login('waiter@test.dev');
    const chef = await login('chef@test.dev');
    const manager = await login('manager@test.dev');
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const t3 = await Table.findOne({ restaurantId: restaurant._id, number: 'T03' }).lean();
    const item = await MenuItem.findOne({ restaurantId: restaurant._id }).lean();
    const tableId = t3!._id.toString();

    const clientRequestId = randomUUID();
    const body = { tableId, guests: 2, items: [{ menuItemId: item!._id.toString(), quantity: 2 }], clientRequestId };
    const created = await request(app).post('/api/v1/orders').set(auth(waiter)).send(body);
    expect(created.status).toBe(201);
    expect(created.body.token).toBeGreaterThanOrEqual(1001);
    expect(created.body.total).toBe(68250); // 2 × ₹325 + 5% tax
    // the device retried: same order back, no duplicate
    const retried = await request(app).post('/api/v1/orders').set(auth(waiter)).send(body);
    expect(retried.status).toBe(200);
    expect(retried.body.id).toBe(created.body.id);

    const id = created.body.id as string;
    const move = (token: string, status: string) => request(app).patch(`/api/v1/orders/${id}/status`).set(auth(token)).send({ status });
    expect((await move(waiter, 'accepted')).status).toBe(403); // kitchen-only step
    expect((await move(chef, 'ready')).status).toBe(409); // cannot skip preparing
    for (const s of ['accepted', 'preparing', 'ready']) expect((await move(chef, s)).status).toBe(200);
    expect((await request(app).post(`/api/v1/tables/${tableId}/bill`).set(auth(manager))).status).toBe(409); // not served yet
    expect((await move(waiter, 'served')).status).toBe(200);

    const bill = await request(app).post(`/api/v1/tables/${tableId}/bill`).set(auth(manager));
    expect(bill.status).toBe(201);
    expect(bill.body.total).toBe(68250);
    const pay = await request(app).post(`/api/v1/bills/${bill.body._id}/pay`).set(auth(manager)).send({ method: 'upi', amount: 68250 });
    expect(pay.status).toBe(200);
    expect((await request(app).post(`/api/v1/bills/${bill.body._id}/pay`).set(auth(manager)).send({ method: 'upi', amount: 68250 })).status).toBe(409);

    const table = await request(app).get(`/api/v1/tables/${tableId}`).set(auth(waiter));
    expect(table.body.status).toBe('cleaning');
    expect((await request(app).patch(`/api/v1/tables/${tableId}/status`).set(auth(waiter)).send({ status: 'available' })).status).toBe(200);
    const order = await request(app).get(`/api/v1/orders/${id}`).set(auth(waiter));
    expect(order.body.status).toBe('completed');
  });

  it('issues unique tokens under concurrency', async () => {
    const { nextOrderToken } = await import('../src/services/counters');
    const tokens = await Promise.all(Array.from({ length: 50 }, () => nextOrderToken(restaurant._id.toString())));
    expect(new Set(tokens).size).toBe(50);
  });

  it('serves the public website endpoints and validates input', async () => {
    const date = bookingDate();
    const avail = await request(app).get(`/api/v1/public/restaurants/test-house/availability?date=${date}&guests=2`);
    expect(avail.status).toBe(200);
    expect(avail.body.slots.length).toBeGreaterThan(0);
    const bad = await request(app).post('/api/v1/public/restaurants/test-house/reservations').send({ date, time: '19:00', guests: 2, name: 'X', phone: '1', email: 'nope' });
    expect(bad.status).toBe(400);
    const good = await request(app)
      .post('/api/v1/public/restaurants/test-house/reservations')
      .send({ date, time: '18:00', guests: 2, name: 'Ananya Sen', phone: '9876543210', email: 'ananya@example.com' });
    expect(good.status).toBe(201);
    expect(good.body.code).toMatch(/^RSV-/);
    const lookup = await request(app).get(`/api/v1/public/restaurants/test-house/reservations/${good.body.code}`);
    expect(lookup.body.name).toBe('Ananya');
    expect(lookup.body).not.toHaveProperty('phone');
  });
});
