// Demo state for the UI phase, built from the same seed data the website uses.
// Times are relative to "now" so the floor always looks live.
import { computeTotals } from '@restaurant-os/shared/money';
import menuJson from '@restaurant-os/shared/mock/menu.json';
import tablesJson from '@restaurant-os/shared/mock/tables.json';
import type { Bill, Order, OrderLine, Reservation, Staff, State, Table } from './types';

const MIN = 60_000;
export const todayIso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const roundTo15 = (t: number) => Math.ceil(t / (15 * MIN)) * 15 * MIN;

export const STAFF: Staff[] = [
  { id: 's1', name: 'Aditi Rao', role: 'admin', active: true, initials: 'AR', shift: 'All day', phone: '+919830010001' },
  { id: 's2', name: 'Kabir Mehta', role: 'manager', active: true, initials: 'KM', shift: '11:00 – 23:30', phone: '+919830010002' },
  { id: 's3', name: 'Nisha Paul', role: 'reception', active: true, initials: 'NP', shift: '11:30 – 20:00', phone: '+919830010003' },
  { id: 's4', name: 'Arjun Sen', role: 'waiter', active: true, initials: 'AS', shift: '12:00 – 23:30', phone: '+919830010004' },
  { id: 's6', name: 'Chef Imran', role: 'kitchen', active: true, initials: 'CI', shift: '11:00 – 23:00', phone: '+919830010006' },
  { id: 's7', name: 'Rohit Bose', role: 'kitchen', active: false, initials: 'RB', shift: 'Off today', phone: '+919830010007' },
];

export function buildSeed(): State {
  const now = Date.now();
  const categories = menuJson.map((c) => ({ id: c.id, name: c.name }));
  const menu = menuJson.flatMap((c) =>
    c.items.map((i) => ({
      id: i.id,
      categoryId: c.id,
      name: i.name,
      description: i.description,
      price: i.price,
      imageUrl: i.imageUrl,
      isVeg: i.isVeg,
      spiceLevel: i.spiceLevel ?? 0,
      isAvailable: i.isAvailable,
    })),
  );
  const item = (n: number, q = 1): OrderLine => {
    const m = menu[n % menu.length]!;
    return { itemId: m.id, name: m.name, unitPrice: m.price, quantity: q, isVeg: m.isVeg };
  };

  const tables: Table[] = tablesJson.map((t) => ({ id: t.id, number: t.number, capacity: t.capacity, location: t.location, status: 'available' }));
  const seat = (i: number, guests: number, minsAgo: number, waiterId = 's4') => {
    const t = tables[i]!;
    Object.assign(t, { status: 'occupied', guests, seatedAt: now - minsAgo * MIN, waiterId });
  };
  seat(0, 2, 52);
  seat(2, 2, 18);
  seat(4, 4, 35);
  seat(5, 3, 9);
  seat(8, 6, 41);
  seat(10, 4, 66);
  Object.assign(tables[10]!, { status: 'bill_pending' });
  Object.assign(tables[6]!, { status: 'cleaning' });
  Object.assign(tables[15]!, { status: 'maintenance' });

  let token = 1001;
  const order = (tableIdx: number, lines: OrderLine[], status: Order['status'], minsAgo: number, note?: string): Order => {
    const t = tables[tableIdx]!;
    const createdAt = now - minsAgo * MIN;
    const flow: Order['status'][] = ['new', 'accepted', 'preparing', 'ready', 'served'];
    const statusAt: Order['statusAt'] = {};
    flow.slice(0, flow.indexOf(status) + 1).forEach((s, i, a) => (statusAt[s] = createdAt + ((minsAgo * MIN) / (a.length + 1)) * i));
    return { id: `o${token}`, token: token++, tableId: t.id, status, lines, note, waiterId: t.waiterId ?? 's4', createdAt, statusAt };
  };
  const orders: Order[] = [
    order(10, [item(0, 2), item(5), item(9, 2)], 'served', 60),
    order(0, [item(1), item(6)], 'served', 45),
    order(8, [item(2, 2), item(7, 2), item(11, 3)], 'served', 38),
    order(4, [item(3), item(8, 2)], 'ready', 26),
    order(0, [item(13)], 'preparing', 14, 'Less spicy'),
    order(8, [item(15, 2), item(4)], 'preparing', 11),
    order(2, [item(1, 2), item(10)], 'accepted', 7),
    order(5, [item(12), item(14), item(3)], 'new', 2, 'Nut allergy — table 6'),
  ];

  const slot = (minsAhead: number) => {
    const d = new Date(roundTo15(now + minsAhead * MIN));
    return { date: todayIso(d), time: hhmm(d) };
  };
  const r = (i: number, name: string, guests: number, at: { date: string; time: string }, status: Reservation['status'], tableIdx?: number, source: Reservation['source'] = 'website', note?: string): Reservation => ({
    id: `r${i}`,
    code: `RSV-${['K7Q2MX', 'B9TZ4H', 'P3NW8R', 'H6CJ2V', 'Z8DL5Q', 'M2XR7T', 'W4FY9K', 'D5GU3N'][i]}`,
    name,
    phone: `+9198${String(30000000 + i * 1234567).slice(0, 8)}`,
    guests,
    date: at.date,
    time: at.time,
    tableId: tableIdx === undefined ? undefined : tables[tableIdx]!.id,
    status,
    source,
    note,
  });
  const tomorrow = todayIso(new Date(now + 24 * 60 * MIN));
  const reservations: Reservation[] = [
    r(0, 'Ishaan Kapoor', 4, slot(-40), 'seated', 4, 'website'),
    r(1, 'Priya Nair', 2, slot(25), 'confirmed', 1, 'website', 'Anniversary — dessert candle'),
    r(2, 'Rahul Ghosh', 6, slot(40), 'confirmed', 12, 'phone'),
    r(3, 'Sana Qureshi', 2, slot(75), 'confirmed', 3, 'website'),
    r(4, 'The Banerjees', 8, slot(120), 'pending', 13, 'phone', 'High chair x1'),
    r(5, 'Vikram Joshi', 3, slot(-90), 'no_show', 7, 'website'),
    r(6, 'Ananya Sen', 2, { date: tomorrow, time: '20:00' }, 'confirmed', 2, 'website'),
    r(7, 'Dev Malhotra', 5, { date: tomorrow, time: '13:30' }, 'confirmed', 9, 'website'),
  ];
  tables[4]!.reservationId = 'r0';

  // table 11 asked for the bill already
  const billed = orders.filter((o) => o.tableId === tables[10]!.id);
  const bills: Bill[] = [
    { id: 'b1', number: `INV-${new Date(now).getFullYear()}-00001`, tableId: tables[10]!.id, orderIds: billed.map((o) => o.id), discount: null, totals: computeTotals(billed.flatMap((o) => o.lines), 500, null), status: 'unpaid', createdAt: now - 4 * MIN },
  ];

  return {
    userId: null,
    staff: STAFF,
    tables,
    categories,
    menu,
    orders,
    reservations,
    bills,
    nextToken: token,
    nextBill: 2,
    taxRateBps: 500,
    toasts: [],
  };
}

/** Seven days of believable history for the reports screen (paise). */
export const HISTORY = {
  revenue7d: [18_42_000, 21_10_500, 16_95_000, 24_80_000, 31_25_500, 38_90_000, 27_35_000],
  covers7d: [96, 112, 88, 131, 164, 202, 141],
  hourly: [2, 6, 11, 9, 4, 1, 0, 3, 10, 18, 22, 16, 7], // 12:00 → 24:00 covers
  payMix: { upi: 54, card: 31, cash: 15 },
};
