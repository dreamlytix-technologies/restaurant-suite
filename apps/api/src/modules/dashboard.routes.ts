import { Router } from 'express';
import { z } from 'zod';
import { ACTIVE_ORDER_STATUSES, ORDER_STATUSES, RESERVATION_STATUSES, TABLE_DISPLAY_STATUSES } from '@restaurant-os/shared';
import { requirePermission } from '../middleware/auth';
import { AuditLog, Bill, Order, Reservation } from '../models';
import { listTablesLive } from '../services/tables';
import { dayBounds, todayIn } from '../utils/time';
import { parse } from '../utils/validate';
import { staffRestaurant } from './context';

export const dashboardRouter = Router();
export const auditRouter = Router();

const zeroes = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

/** Everything the live dashboard tiles need, in one round trip. Clients re-fetch on dashboard.invalidate. */
dashboardRouter.get('/summary', requirePermission('dashboard:read'), async (req, res) => {
  const r = await staffRestaurant(req);
  const tz = r.timezone ?? 'Asia/Kolkata';
  const today = todayIn(tz);
  const { start, end } = dayBounds(today, tz);

  const [tables, orderAgg, activeTokens, reservationAgg, sales] = await Promise.all([
    listTablesLive(r),
    Order.aggregate<{ _id: string; n: number }>([
      { $match: { restaurantId: r._id, createdAt: { $gte: start, $lt: end } } },
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]),
    Order.find({ restaurantId: r._id, status: { $in: ACTIVE_ORDER_STATUSES } })
      .select({ tokenNumber: 1, tableNumber: 1, status: 1 })
      .sort({ tokenNumber: 1 })
      .lean(),
    Reservation.aggregate<{ _id: string; n: number; guests: number }>([
      { $match: { restaurantId: r._id, date: today } },
      { $group: { _id: '$status', n: { $sum: 1 }, guests: { $sum: '$guests' } } },
    ]),
    Bill.aggregate<{ revenue: number; bills: number; tax: number; discount: number }>([
      { $match: { restaurantId: r._id, status: 'paid', paidAt: { $gte: start, $lt: end } } },
      { $group: { _id: null, revenue: { $sum: '$total' }, bills: { $sum: 1 }, tax: { $sum: '$tax' }, discount: { $sum: '$discount' } } },
    ]),
  ]);

  const tableCounts = zeroes(TABLE_DISPLAY_STATUSES);
  for (const t of tables) tableCounts[t.displayStatus] += 1;
  const orderCounts = zeroes(ORDER_STATUSES);
  for (const o of orderAgg) orderCounts[o._id as keyof typeof orderCounts] = o.n;
  const reservationCounts = zeroes(RESERVATION_STATUSES);
  for (const x of reservationAgg) reservationCounts[x._id as keyof typeof reservationCounts] = x.n;
  const s = sales[0] ?? { revenue: 0, bills: 0, tax: 0, discount: 0 };

  res.json({
    date: today,
    tables: { total: tables.length, ...tableCounts },
    orders: {
      ...orderCounts,
      current: orderCounts.new + orderCounts.accepted + orderCounts.preparing + orderCounts.ready + orderCounts.served,
      pending: orderCounts.new + orderCounts.accepted + orderCounts.preparing,
    },
    activeTokens: activeTokens.map((t) => ({ id: t._id.toString(), token: t.tokenNumber, table: t.tableNumber, status: t.status })),
    reservations: {
      total: reservationAgg.reduce((a, x) => a + x.n, 0),
      guests: reservationAgg.filter((x) => !['cancelled', 'no_show'].includes(x._id)).reduce((a, x) => a + x.guests, 0),
      ...reservationCounts,
    },
    sales: { revenue: s.revenue, bills: s.bills, tax: s.tax, discount: s.discount, averageBill: s.bills ? Math.round(s.revenue / s.bills) : 0 },
  });
});

auditRouter.get('/', requirePermission('audit:read'), async (req, res) => {
  const r = await staffRestaurant(req);
  const q = parse(z.object({ entity: z.string().max(40).optional(), limit: z.coerce.number().int().min(1).max(500).default(100) }), req.query);
  const items = await AuditLog.find({ restaurantId: r._id, ...(q.entity ? { entity: q.entity } : {}) })
    .sort({ at: -1 })
    .limit(q.limit)
    .lean();
  res.json({ items });
});
