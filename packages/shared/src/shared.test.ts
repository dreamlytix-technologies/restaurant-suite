import { describe, expect, it } from 'vitest';
import {
  ORDER_TRANSITIONS,
  RESERVATION_TRANSITIONS,
  TABLE_TRANSITIONS,
  canTransition,
  computeTotals,
  hasPermission,
  phone,
  publicReservationSchema,
} from './index';

describe('computeTotals', () => {
  it('matches the worked example from the spec (₹850 + 5% tax = ₹892.50)', () => {
    const t = computeTotals(
      [
        { unitPrice: 32500, quantity: 2 }, // 2 × Chicken Biryani ₹325
        { unitPrice: 6000, quantity: 1 }, // 1 × Butter Naan ₹60
        { unitPrice: 7000, quantity: 2 }, // 2 × Coke ₹70
      ],
      500,
    );
    expect(t.subtotal).toBe(85000);
    expect(t.tax).toBe(4250);
    expect(t.total).toBe(89250);
  });

  it('applies discount before tax and never below zero', () => {
    const t = computeTotals([{ unitPrice: 10000, quantity: 1 }], 500, { type: 'percent', value: 10 });
    expect(t).toMatchObject({ subtotal: 10000, discount: 1000, tax: 450, total: 9450 });
    expect(computeTotals([{ unitPrice: 1000, quantity: 1 }], 0, { type: 'amount', value: 5000 }).total).toBe(0);
  });
});

describe('status machines', () => {
  it('only allows the kitchen flow forward', () => {
    expect(canTransition(ORDER_TRANSITIONS, 'new', 'accepted')).toBe(true);
    expect(canTransition(ORDER_TRANSITIONS, 'ready', 'preparing')).toBe(false);
    expect(canTransition(ORDER_TRANSITIONS, 'served', 'cancelled')).toBe(false);
    expect(canTransition(ORDER_TRANSITIONS, 'completed', 'new')).toBe(false);
  });
  it('follows the table lifecycle', () => {
    expect(canTransition(TABLE_TRANSITIONS, 'occupied', 'bill_pending')).toBe(true);
    expect(canTransition(TABLE_TRANSITIONS, 'bill_pending', 'cleaning')).toBe(true);
    expect(canTransition(TABLE_TRANSITIONS, 'cleaning', 'available')).toBe(true);
    expect(canTransition(TABLE_TRANSITIONS, 'available', 'bill_pending')).toBe(false);
  });
  it('treats terminal reservation states as final', () => {
    expect(RESERVATION_TRANSITIONS.cancelled).toHaveLength(0);
    expect(canTransition(RESERVATION_TRANSITIONS, 'confirmed', 'arrived')).toBe(true);
    expect(canTransition(RESERVATION_TRANSITIONS, 'no_show', 'seated')).toBe(false);
  });
});

describe('permissions', () => {
  it('keeps kitchen away from billing and staff', () => {
    expect(hasPermission('kitchen', 'kitchen:update')).toBe(true);
    expect(hasPermission('kitchen', 'billing:manage')).toBe(false);
    expect(hasPermission('waiter', 'staff:manage')).toBe(false);
    expect(hasPermission('waiter', 'orders:discount')).toBe(false);
    expect(hasPermission('manager', 'orders:discount')).toBe(true);
  });
});

describe('validation', () => {
  it('normalises Indian phone numbers', () => {
    expect(phone.parse('98765 43210')).toBe('+919876543210');
    expect(phone.safeParse('123').success).toBe(false);
  });
  it('rejects the honeypot and bad times', () => {
    const base = { date: '2026-12-01', time: '19:30', guests: 2, name: 'Asha', phone: '9876543210', email: 'a@b.co' };
    expect(publicReservationSchema.safeParse(base).success).toBe(true);
    expect(publicReservationSchema.safeParse({ ...base, website: 'spam' }).success).toBe(false);
    expect(publicReservationSchema.safeParse({ ...base, time: '25:00' }).success).toBe(false);
  });
});
