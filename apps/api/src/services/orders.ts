import mongoose, { Types } from 'mongoose';
import {
  KITCHEN_ACTIVE_STATUSES,
  ORDER_STATUS_PERMISSION,
  ORDER_TRANSITIONS,
  REALTIME_EVENTS,
  canTransition,
  computeTotals,
  hasPermission,
  type Discount,
  type OrderStatus,
  type PaymentMethod,
} from '@restaurant-os/shared';
import type { AuthUser } from '../middleware/auth';
import { Bill, Customer, MenuItem, Order, Reservation, Table, type MenuItemT, type OrderT, type RestaurantT, type TableT } from '../models';
import { emit, emitToRestaurant, rooms } from '../realtime/io';
import { badRequest, conflict, forbidden, isDuplicateKeyError, notFound } from '../utils/errors';
import { nextBillNumber, nextOrderToken } from './counters';
import { notifyStaff } from './notifications';
import { emitTable, releaseSessionLocks, seatTable } from './tables';

export interface CreateOrderInput {
  tableId: string;
  items: { menuItemId: string; quantity: number; addOnIds?: string[]; notes?: string }[];
  notes?: string;
  guests?: number;
  customerName?: string;
  discount?: Discount | null;
  clientRequestId?: string;
}

export function serializeOrder(o: OrderT) {
  return {
    id: o._id.toString(),
    token: o.tokenNumber,
    tableId: o.tableId.toString(),
    tableNumber: o.tableNumber,
    sessionId: o.sessionId.toString(),
    customerName: o.customerName,
    status: o.status,
    items: o.items.map((i) => ({
      id: (i as { _id?: Types.ObjectId })._id?.toString(),
      menuItemId: i.menuItemId.toString(),
      name: i.name,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      addOns: i.addOns,
      notes: i.notes,
      isVeg: i.isVeg,
      lineTotal: i.lineTotal,
    })),
    notes: o.notes,
    subtotal: o.subtotal,
    discount: o.discount,
    tax: o.tax,
    total: o.total,
    waiterId: o.waiterId?.toString(),
    statusHistory: o.statusHistory.map((h) => ({ status: h.status, at: h.at?.toISOString(), by: h.by?.toString() })),
    createdAt: (o as { createdAt?: Date }).createdAt?.toISOString(),
    updatedAt: (o as { updatedAt?: Date }).updatedAt?.toISOString(),
  };
}

function broadcastOrder(restaurantId: string, o: OrderT, event: typeof REALTIME_EVENTS.orderCreated | typeof REALTIME_EVENTS.orderUpdated) {
  const payload = serializeOrder(o);
  emit([rooms.restaurant(restaurantId)], event, payload);
  emitTable(restaurantId, o.tableId);
}

/** Creates an order + token. Prices always come from the menu on the server, never from the device. */
export async function createOrder(r: RestaurantT, input: CreateOrderInput, actor: AuthUser) {
  if (input.clientRequestId) {
    const existing = await Order.findOne({ restaurantId: r._id, clientRequestId: input.clientRequestId }).lean<OrderT>();
    if (existing) return { order: existing, created: false };
  }

  let table = await Table.findOne({ _id: input.tableId, restaurantId: r._id, isActive: true }).lean<TableT>();
  if (!table) throw notFound('Table');
  if (table.status === 'cleaning' || table.status === 'maintenance') {
    throw conflict('TABLE_NOT_READY', `Table ${table.number} is ${table.status}`);
  }
  if (table.status === 'available') {
    // fast path for walk-ins: ordering on a free table seats it
    await seatTable(r, table._id.toString(), { guests: input.guests ?? 1, customerName: input.customerName }, actor.id);
    table = (await Table.findById(table._id).lean<TableT>())!;
  } else if (table.status === 'bill_pending') {
    // guest ordered more after the bill was printed: reopen
    await Table.updateOne({ _id: table._id, status: 'bill_pending' }, { $set: { status: 'occupied', statusChangedAt: new Date() } });
    await Bill.updateOne({ sessionId: table.session?.sessionId, status: 'unpaid' }, { $set: { status: 'void' } });
  }
  if (!table.session) throw conflict('TABLE_NOT_SEATED', 'Seat the guests before ordering');

  const ids = [...new Set(input.items.map((i) => i.menuItemId))];
  const menu = await MenuItem.find({ _id: { $in: ids }, restaurantId: r._id, isActive: true }).lean<MenuItemT[]>();
  const byId = new Map(menu.map((m) => [m._id.toString(), m]));

  const items = input.items.map((line) => {
    const m = byId.get(line.menuItemId);
    if (!m) throw badRequest('One of the items is no longer on the menu');
    if (!m.isAvailable) throw conflict('ITEM_UNAVAILABLE', `${m.name} is sold out`);
    const addOns = (line.addOnIds ?? []).map((aid) => {
      const a = (m.addOns ?? []).find((x) => (x as { _id?: Types.ObjectId })._id?.toString() === aid && x.isActive !== false);
      if (!a) throw badRequest(`Unknown add-on for ${m.name}`);
      return { name: a.name ?? '', price: a.price ?? 0 };
    });
    const unitPrice = m.price + addOns.reduce((s, a) => s + a.price, 0);
    return {
      menuItemId: m._id,
      name: m.name,
      unitPrice,
      quantity: line.quantity,
      addOns,
      notes: line.notes ?? '',
      isVeg: m.isVeg,
      lineTotal: unitPrice * line.quantity,
    };
  });

  let discountInfo: { type: Discount['type']; value: number; approvedBy: string } | undefined;
  if (input.discount && input.discount.value > 0) {
    if (!hasPermission(actor.role, 'orders:discount')) throw forbidden('Only a manager can apply discounts');
    if (input.discount.type === 'percent' && input.discount.value > (r.maxDiscountPercent ?? 20)) {
      throw badRequest(`Discount cannot exceed ${r.maxDiscountPercent ?? 20}%`);
    }
    discountInfo = { ...input.discount, approvedBy: actor.id };
  }
  const totals = computeTotals(items, r.taxRateBps ?? 500, input.discount);
  const now = new Date();

  try {
    const tokenNumber = await nextOrderToken(r._id.toString());
    const doc = await Order.create({
      restaurantId: r._id,
      tokenNumber,
      tableId: table._id,
      tableNumber: table.number,
      sessionId: table.session.sessionId,
      reservationId: table.session.reservationId,
      customerId: table.session.customerId,
      customerName: table.session.customerName,
      items,
      notes: input.notes ?? '',
      status: 'new',
      subtotal: totals.subtotal,
      discount: totals.discount,
      discountInfo,
      tax: totals.tax,
      total: totals.total,
      waiterId: table.session.waiterId ?? actor.id,
      clientRequestId: input.clientRequestId,
      statusHistory: [{ status: 'new', at: now, by: actor.id }],
    });
    const order = doc.toObject() as OrderT;
    broadcastOrder(r._id.toString(), order, REALTIME_EVENTS.orderCreated);
    void notifyStaff({
      restaurantId: r._id.toString(),
      type: 'order.new',
      title: `New order · Token #${order.tokenNumber}`,
      body: `Table ${order.tableNumber} · ${order.items.reduce((s, i) => s + i.quantity, 0)} items`,
      roles: ['kitchen', 'manager'],
      data: { orderId: order._id.toString(), token: order.tokenNumber },
    });
    return { order, created: true };
  } catch (err) {
    if (isDuplicateKeyError(err) && input.clientRequestId) {
      // the same device request raced itself; return the order that won
      const existing = await Order.findOne({ restaurantId: r._id, clientRequestId: input.clientRequestId }).lean<OrderT>();
      if (existing) return { order: existing, created: false };
    }
    throw err;
  }
}

export async function updateOrderStatus(r: RestaurantT, orderId: string, to: OrderStatus, actor: AuthUser, reason?: string) {
  const order = await Order.findOne({ _id: orderId, restaurantId: r._id }).lean<OrderT>();
  if (!order) throw notFound('Order');
  const from = order.status as OrderStatus;
  if (!canTransition(ORDER_TRANSITIONS, from, to)) {
    throw conflict('INVALID_TRANSITION', `Token #${order.tokenNumber} cannot go from ${from} to ${to}`);
  }
  if (to === 'completed') throw badRequest('Orders complete automatically when the bill is paid');
  // waiters may void an order the kitchen has not accepted yet; later cancellations need a manager
  const needed = to === 'cancelled' && from === 'new' ? 'orders:create' : ORDER_STATUS_PERMISSION[to];
  if (!hasPermission(actor.role, needed)) throw forbidden(`Your role cannot mark orders ${to}`);

  const now = new Date();
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: from },
    {
      $set: { status: to, ...(to === 'cancelled' ? { cancelReason: reason ?? '' } : {}) },
      $push: { statusHistory: { status: to, at: now, by: actor.id } },
    },
    { new: true },
  ).lean<OrderT>();
  if (!updated) throw conflict('STALE_STATUS', `Token #${order.tokenNumber} was just updated by someone else`);

  const rid = r._id.toString();
  broadcastOrder(rid, updated, REALTIME_EVENTS.orderUpdated);
  if (to === 'ready') {
    emitToRestaurant(rid, REALTIME_EVENTS.orderReady, { id: updated._id.toString(), token: updated.tokenNumber, tableNumber: updated.tableNumber });
    void notifyStaff({
      restaurantId: rid,
      type: 'order.ready',
      title: `Token #${updated.tokenNumber} is ready`,
      body: `Serve table ${updated.tableNumber}`,
      userId: updated.waiterId?.toString(),
      data: { orderId: updated._id.toString() },
    });
  }
  return updated;
}

export async function listOrders(
  r: RestaurantT,
  q: { status?: OrderStatus[]; tableId?: string; sessionId?: string; since?: Date; limit?: number; kitchen?: boolean },
) {
  const filter: Record<string, unknown> = { restaurantId: r._id };
  if (q.kitchen) filter.status = { $in: KITCHEN_ACTIVE_STATUSES };
  else if (q.status?.length) filter.status = { $in: q.status };
  if (q.tableId) filter.tableId = new Types.ObjectId(q.tableId);
  if (q.sessionId) filter.sessionId = new Types.ObjectId(q.sessionId);
  if (q.since) filter.createdAt = { $gte: q.since };
  return Order.find(filter)
    .sort({ createdAt: q.kitchen ? 1 : -1 }) // kitchen works oldest-first
    .limit(Math.min(q.limit ?? 100, 500))
    .lean<OrderT[]>();
}

// ------------------------------------------------------------------- billing

/** Builds (or refreshes) the open bill for a table's current seating and flips the table to bill pending. */
/**
 * Bill totals. Without a bill discount: the sum of the orders (each already priced with its own discount and tax).
 * With one: recomputed from every order line so the discount and tax apply to the whole bill.
 */
function billTotals(orders: OrderT[], rule: Discount | null, taxRateBps: number) {
  if (!rule) {
    return orders.reduce(
      (acc, o) => ({ subtotal: acc.subtotal + o.subtotal, discount: acc.discount + o.discount, tax: acc.tax + o.tax, total: acc.total + o.total }),
      { subtotal: 0, discount: 0, tax: 0, total: 0 },
    );
  }
  const lines = orders.flatMap((o) => o.items.map((i) => ({ unitPrice: i.lineTotal, quantity: 1 })));
  const t = computeTotals(lines, taxRateBps, rule);
  return { subtotal: t.subtotal, discount: t.discount, tax: t.tax, total: t.total };
}

/** Manager discount on an open bill (percent or fixed amount); null removes it. */
export async function applyBillDiscount(r: RestaurantT, billId: string, rule: Discount | null) {
  const bill = await Bill.findOne({ _id: billId, restaurantId: r._id }).lean();
  if (!bill) throw notFound('Bill');
  if (bill.status !== 'unpaid') throw conflict('BILL_CLOSED', `Bill #${bill.billNumber} is already ${bill.status}`);
  if (rule?.type === 'percent' && (rule.value < 0 || rule.value > 100)) throw badRequest('Percent must be between 0 and 100');
  const orders = await Order.find({ _id: { $in: bill.orderIds }, status: { $ne: 'cancelled' } }).lean<OrderT[]>();
  const totals = billTotals(orders, rule, r.taxRateBps);
  const updated = await Bill.findOneAndUpdate({ _id: bill._id, status: 'unpaid' }, { $set: { discountRule: rule, ...totals } }, { new: true }).lean();
  if (!updated) throw conflict('BILL_CLOSED', 'This bill was just settled by someone else');
  emitToRestaurant(r._id.toString(), REALTIME_EVENTS.billUpdated, { billId: bill._id.toString(), tableId: bill.tableId.toString() });
  emitTable(r._id.toString(), bill.tableId);
  return updated;
}

export async function generateBill(r: RestaurantT, tableId: string, actor: AuthUser) {
  const table = await Table.findOne({ _id: tableId, restaurantId: r._id }).lean<TableT>();
  if (!table) throw notFound('Table');
  if (!table.session || !['occupied', 'bill_pending'].includes(table.status)) {
    throw conflict('NO_ACTIVE_SESSION', `Table ${table.number} has nobody seated`);
  }
  const orders = await Order.find({ sessionId: table.session.sessionId, status: { $ne: 'cancelled' } }).lean<OrderT[]>();
  if (orders.length === 0) throw conflict('NO_ORDERS', 'There is nothing to bill on this table');
  const pending = orders.filter((o) => o.status !== 'served' && o.status !== 'completed');
  if (pending.length) {
    throw conflict('ORDERS_NOT_SERVED', 'Some orders are still in the kitchen', {
      tokens: pending.map((o) => ({ token: o.tokenNumber, status: o.status })),
    });
  }
  const open = await Bill.findOne({ sessionId: table.session.sessionId, status: 'unpaid' }).select({ discountRule: 1 }).lean();
  const totals = billTotals(orders, (open?.discountRule as Discount | null | undefined) ?? null, r.taxRateBps);
  const fields = {
    tableId: table._id,
    tableNumber: table.number,
    reservationId: table.session.reservationId,
    customerName: table.session.customerName,
    orderIds: orders.map((o) => o._id),
    ...totals,
  };

  let bill = await Bill.findOneAndUpdate({ sessionId: table.session.sessionId, status: 'unpaid' }, { $set: fields }, { new: true }).lean();
  if (!bill) {
    try {
      bill = (
        await Bill.create({
          restaurantId: r._id,
          billNumber: await nextBillNumber(r._id.toString()),
          sessionId: table.session.sessionId,
          createdBy: actor.id,
          ...fields,
        })
      ).toObject();
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
      bill = await Bill.findOne({ sessionId: table.session.sessionId, status: 'unpaid' }).lean();
    }
  }
  if (table.status === 'occupied') {
    await Table.updateOne({ _id: table._id, status: 'occupied' }, { $set: { status: 'bill_pending', statusChangedAt: new Date() } });
  }
  emitToRestaurant(r._id.toString(), REALTIME_EVENTS.billUpdated, { billId: bill!._id.toString(), tableId: table._id.toString() });
  emitTable(r._id.toString(), table._id);
  return bill!;
}

/**
 * Records payment and closes the seating in one transaction:
 * bill → paid, orders → completed, reservation → completed, table → cleaning, holds released.
 */
export async function payBill(
  r: RestaurantT,
  billId: string,
  input: { method: PaymentMethod; amount: number; reference?: string },
  actor: AuthUser,
) {
  const bill = await Bill.findOne({ _id: billId, restaurantId: r._id }).lean();
  if (!bill) throw notFound('Bill');
  if (bill.status !== 'unpaid') throw conflict('BILL_CLOSED', `Bill #${bill.billNumber} is already ${bill.status}`);
  if (input.amount < (bill.total ?? 0)) throw badRequest('Amount received is less than the bill total');
  const now = new Date();
  const table = await Table.findById(bill.tableId).lean<TableT>();

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const paid = await Bill.findOneAndUpdate(
        { _id: bill._id, status: 'unpaid' },
        {
          $set: { status: 'paid', paidAt: now },
          $push: { payments: { method: input.method, amount: bill.total, reference: input.reference, receivedBy: actor.id, at: now } },
        },
        { session },
      );
      if (!paid) throw conflict('BILL_CLOSED', 'This bill was just settled by someone else');
      await Order.updateMany(
        { _id: { $in: bill.orderIds }, status: 'served' },
        { $set: { status: 'completed' }, $push: { statusHistory: { status: 'completed', at: now, by: actor.id } } },
        { session },
      );
      if (bill.reservationId) {
        await Reservation.updateOne(
          { _id: bill.reservationId, status: 'seated' },
          { $set: { status: 'completed', completedAt: now }, $push: { statusHistory: { status: 'completed', at: now, by: actor.id } } },
          { session },
        );
      }
      await Table.updateOne(
        { _id: bill.tableId, 'session.sessionId': bill.sessionId },
        { $set: { status: 'cleaning', statusChangedAt: now, session: null } },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  if (table) await releaseSessionLocks(table, now);
  if (table?.session?.customerId) {
    await Customer.updateOne({ _id: table.session.customerId }, { $inc: { visitCount: 1 }, $set: { lastVisitAt: now } });
  }
  const rid = r._id.toString();
  emitToRestaurant(rid, REALTIME_EVENTS.billUpdated, { billId: bill._id.toString(), status: 'paid' });
  emitTable(rid, bill.tableId);
  void notifyStaff({
    restaurantId: rid,
    type: 'table.attention',
    title: `Table ${bill.tableNumber} needs cleaning`,
    body: `Bill #${bill.billNumber} paid`,
    roles: ['waiter', 'manager'],
    data: { tableId: bill.tableId.toString() },
  });
  return { ...bill, status: 'paid' as const, paidAt: now, change: input.amount - (bill.total ?? 0) };
}
