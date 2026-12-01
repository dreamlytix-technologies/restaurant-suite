// In-memory demo store for the UI phase. Every action enforces the same rules the API will
// (role permissions + status machines from @restaurant-os/shared), so the UI behaves like production.
// In the API phase these actions become REST calls + Socket.IO events with the same shapes.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ORDER_STATUS_PERMISSION,
  ORDER_TRANSITIONS,
  RESERVATION_TRANSITIONS,
  TABLE_TRANSITIONS,
  canTransition,
  hasPermission,
  type OrderStatus,
  type PaymentMethod,
  type Permission,
  type ReservationStatus,
  type TableDisplayStatus,
  type TableStatus,
} from '@restaurant-os/shared/constants';
import { computeTotals, type Discount } from '@restaurant-os/shared/money';
import { Platform, useColorScheme } from 'react-native';
import { applyTheme, type Mode, type ThemePref } from '../theme';
import { time12 } from '../format';
import { buildSeed, hhmm, todayIso } from './seed';
import type { Bill, OrderLine, Reservation, Staff, State, Table, Toast } from './types';

type Result = { ok: true; id?: string } | { ok: false; error: string };
/** sendOtp result. `demoCode` exists only while SMS is not connected (UI phase); the API will never return it. */
type OtpSent = { ok: true; staff: Staff; expiresAt: number; resendAt: number; demoCode: string } | { ok: false; error: string };

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_RESEND_MS = 30_000;
export const OTP_MAX_TRIES = 5;
/** Normalise any typed number to E.164 (+91 + last 10 digits). */
export const toE164 = (raw: string) => `+91${raw.replace(/\D/g, '').slice(-10)}`;
const fail = (error: string): Result => ({ ok: false, error });
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

const HOLD_WINDOW_MIN = 45;

export function displayStatus(t: Table, reservations: Reservation[], now = Date.now()): TableDisplayStatus {
  if (t.status !== 'available') return t.status;
  const today = todayIso(new Date(now));
  const nowMin = new Date(now).getHours() * 60 + new Date(now).getMinutes();
  const soon = reservations.some((r) => {
    if (r.tableId !== t.id || r.date !== today || !['confirmed', 'pending', 'arrived'].includes(r.status)) return false;
    const [h = 0, m = 0] = r.time.split(':').map(Number);
    const start = h * 60 + m;
    return start - nowMin <= HOLD_WINDOW_MIN && start - nowMin > -30;
  });
  return soon ? 'reserved' : 'available';
}

function useStoreValue() {
  const [s, setS] = useState<State>(buildSeed);
  const ref = useRef(s);
  ref.current = s;
  const toastId = useRef(1);

  const me: Staff | null = s.staff.find((x) => x.id === s.userId) ?? null;
  const can = useCallback((p: Permission) => !!me && hasPermission(me.role, p), [me]);

  /** Apply a change to a draft copy; the change returns a Result. */
  const run = useCallback((fn: (d: State) => Result): Result => {
    const draft = clone(ref.current);
    const res = fn(draft);
    if (res.ok) {
      ref.current = draft;
      setS(draft);
    }
    return res;
  }, []);

  const toast = useCallback((title: string, tone: Toast['tone'] = 'info', body?: string) => {
    const id = toastId.current++;
    setS((p) => ({ ...p, toasts: [...p.toasts.slice(-2), { id, title, body, tone }] }));
    setTimeout(() => setS((p) => ({ ...p, toasts: p.toasts.filter((t) => t.id !== id) })), 3200);
  }, []);

  const guard = (p: Permission): Result | null => (me && hasPermission(me.role, p) ? null : fail('Your role cannot do this.'));

  // Pending OTP challenge (kept outside render state; the API will hold this server-side, hashed).
  const otp = useRef<{ phone: string; staffId: string; code: string; expiresAt: number; resendAt: number; tries: number } | null>(null);

  const actions = {
    /** Step 1: find the staff member by mobile number and issue a 6-digit code. */
    sendOtp: (rawPhone: string): OtpSent => {
      const phone = toE164(rawPhone);
      if (!/^\+91[6-9]\d{9}$/.test(phone)) return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
      const staff = ref.current.staff.find((x) => x.phone === phone);
      if (!staff) return { ok: false, error: 'No staff account uses this number.' };
      if (!staff.active) return { ok: false, error: 'This account is switched off. Ask a manager to turn it on.' };
      const now = Date.now();
      if (otp.current?.phone === phone && now < otp.current.resendAt) {
        return { ok: false, error: `Wait ${Math.ceil((otp.current.resendAt - now) / 1000)}s before asking for a new code.` };
      }
      const code = String(Math.floor(100_000 + Math.random() * 900_000));
      otp.current = { phone, staffId: staff.id, code, expiresAt: now + OTP_TTL_MS, resendAt: now + OTP_RESEND_MS, tries: 0 };
      return { ok: true, staff, expiresAt: otp.current.expiresAt, resendAt: otp.current.resendAt, demoCode: code };
    },
    /** Step 2: check the code; signs in on success. */
    verifyOtp: (rawPhone: string, code: string): Result => {
      const c = otp.current;
      if (!c || c.phone !== toE164(rawPhone)) return fail('Request a code first.');
      if (Date.now() > c.expiresAt) return (otp.current = null), fail('This code has expired. Send a new one.');
      if (c.tries >= OTP_MAX_TRIES) return fail('Too many wrong codes. Send a new one.');
      if (code !== c.code) {
        c.tries++;
        const left = OTP_MAX_TRIES - c.tries;
        return fail(left ? `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Send a new one.');
      }
      otp.current = null;
      return run((d) => ((d.userId = c.staffId), { ok: true, id: c.staffId }));
    },
    login: (staffId: string) => run((d) => ((d.userId = staffId), { ok: true })),
    logout: () => run((d) => ((d.userId = null), { ok: true })),
    reset: () => setS({ ...buildSeed(), userId: ref.current.userId }),

    setTableStatus: (tableId: string, to: TableStatus) =>
      run((d) => {
        const g = guard('tables:operate');
        if (g) return g;
        const t = d.tables.find((x) => x.id === tableId);
        if (!t) return fail('Table not found');
        if (!canTransition(TABLE_TRANSITIONS, t.status, to)) return fail(`Can't go from ${t.status} to ${to}`);
        if (to === 'available' && t.status === 'occupied' && d.orders.some((o) => o.tableId === t.id && !['completed', 'cancelled'].includes(o.status)))
          return fail('Table has open orders — bill it first.');
        t.status = to;
        if (to === 'available' || to === 'cleaning' || to === 'maintenance') Object.assign(t, { guests: undefined, seatedAt: undefined, reservationId: undefined });
        return { ok: true };
      }),

    seatTable: (tableId: string, guests: number, reservationId?: string) =>
      run((d) => {
        const g = guard('tables:operate');
        if (g) return g;
        const t = d.tables.find((x) => x.id === tableId);
        if (!t) return fail('Table not found');
        if (t.status !== 'available') return fail(`Table ${t.number} is not free`);
        if (guests < 1 || guests > t.capacity) return fail(`Table ${t.number} seats up to ${t.capacity}`);
        Object.assign(t, { status: 'occupied', guests, seatedAt: Date.now(), waiterId: d.userId ?? undefined, reservationId });
        if (reservationId) {
          const r = d.reservations.find((x) => x.id === reservationId);
          if (r) Object.assign(r, { status: 'seated', tableId });
        }
        return { ok: true };
      }),

    createOrder: (tableId: string, lines: OrderLine[], note?: string) =>
      run((d) => {
        const g = guard('orders:create');
        if (g) return g;
        const t = d.tables.find((x) => x.id === tableId);
        if (!t) return fail('Pick a table');
        if (!['occupied', 'bill_pending'].includes(t.status)) return fail(`Seat guests at ${t.number} first`);
        const clean = lines.filter((l) => l.quantity > 0);
        if (!clean.length) return fail('Add at least one dish');
        const unavailable = clean.find((l) => !d.menu.find((m) => m.id === l.itemId)?.isAvailable);
        if (unavailable) return fail(`${unavailable.name} is sold out`);
        if (t.status === 'bill_pending') {
          t.status = 'occupied'; // reopen bill
          d.bills = d.bills.filter((b) => !(b.tableId === t.id && b.status === 'unpaid'));
        }
        const token = d.nextToken++;
        const now = Date.now();
        d.orders.push({ id: `o${token}`, token, tableId, status: 'new', lines: clean, note, waiterId: d.userId ?? 's4', createdAt: now, statusAt: { new: now } });
        return { ok: true, id: `o${token}` };
      }),

    advanceOrder: (orderId: string, to: OrderStatus) =>
      run((d) => {
        const o = d.orders.find((x) => x.id === orderId);
        if (!o) return fail('Order not found');
        const g = guard(ORDER_STATUS_PERMISSION[to]);
        if (g) return g;
        if (!canTransition(ORDER_TRANSITIONS, o.status, to)) return fail(`Can't move ${o.status} → ${to}`);
        o.status = to;
        o.statusAt[to] = Date.now();
        return { ok: true };
      }),

    toggleItem: (itemId: string) =>
      run((d) => {
        const g = guard('menu:availability');
        if (g) return g;
        const m = d.menu.find((x) => x.id === itemId);
        if (!m) return fail('Item not found');
        m.isAvailable = !m.isAvailable;
        return { ok: true };
      }),

    requestBill: (tableId: string, discount: Discount | null = null) =>
      run((d) => {
        const g = guard('billing:read');
        if (g) return g;
        const t = d.tables.find((x) => x.id === tableId);
        if (!t) return fail('Table not found');
        const open = d.orders.filter((o) => o.tableId === tableId && !['completed', 'cancelled'].includes(o.status));
        if (!open.length) return fail('No orders to bill');
        if (open.some((o) => o.status !== 'served')) return fail('Some dishes are not served yet');
        const totals = computeTotals(open.flatMap((o) => o.lines), d.taxRateBps, discount);
        const existing = d.bills.find((b) => b.tableId === tableId && b.status === 'unpaid');
        if (existing) Object.assign(existing, { orderIds: open.map((o) => o.id), totals, discount });
        else
          d.bills.push({
            id: `b${d.nextBill}`,
            number: `INV-${new Date().getFullYear()}-${String(d.nextBill++).padStart(5, '0')}`,
            tableId,
            orderIds: open.map((o) => o.id),
            discount,
            totals,
            status: 'unpaid',
            createdAt: Date.now(),
          });
        if (t.status === 'occupied') t.status = 'bill_pending';
        return { ok: true, id: (existing ?? d.bills[d.bills.length - 1]!).id };
      }),

    applyDiscount: (billId: string, discount: Discount | null) =>
      run((d) => {
        const g = guard('orders:discount');
        if (g) return g;
        const b = d.bills.find((x) => x.id === billId);
        if (!b || b.status !== 'unpaid') return fail('Bill is closed');
        const lines = d.orders.filter((o) => b.orderIds.includes(o.id)).flatMap((o) => o.lines);
        b.discount = discount;
        b.totals = computeTotals(lines, d.taxRateBps, discount);
        return { ok: true };
      }),

    payBill: (billId: string, method: PaymentMethod) =>
      run((d) => {
        const g = guard('billing:manage');
        if (g) return g;
        const b = d.bills.find((x) => x.id === billId);
        if (!b || b.status !== 'unpaid') return fail('Bill is already closed');
        Object.assign(b, { status: 'paid', method, paidAt: Date.now() });
        d.orders.forEach((o) => {
          if (b.orderIds.includes(o.id)) Object.assign(o, { status: 'completed', statusAt: { ...o.statusAt, completed: Date.now() } });
        });
        const t = d.tables.find((x) => x.id === b.tableId);
        if (t) {
          const r = d.reservations.find((x) => x.id === t.reservationId);
          if (r && r.status === 'seated') r.status = 'completed';
          Object.assign(t, { status: 'cleaning', guests: undefined, seatedAt: undefined, reservationId: undefined });
        }
        return { ok: true };
      }),

    setReservationStatus: (id: string, to: ReservationStatus) =>
      run((d) => {
        const g = guard('reservations:manage');
        if (g) return g;
        const r = d.reservations.find((x) => x.id === id);
        if (!r) return fail('Reservation not found');
        if (!canTransition(RESERVATION_TRANSITIONS, r.status, to)) return fail(`Can't move ${r.status} → ${to}`);
        r.status = to;
        return { ok: true };
      }),

    addReservation: (input: Omit<Reservation, 'id' | 'code' | 'status'>) =>
      run((d) => {
        const g = guard('reservations:manage');
        if (g) return g;
        if (input.tableId) {
          const t = d.tables.find((x) => x.id === input.tableId);
          if (t && input.guests > t.capacity) return fail(`Table ${t.number} seats up to ${t.capacity}`);
          const [h = 0, m = 0] = input.time.split(':').map(Number);
          const start = h * 60 + m;
          const clash = d.reservations.find((r) => {
            if (r.tableId !== input.tableId || r.date !== input.date || !['pending', 'confirmed', 'arrived', 'seated'].includes(r.status)) return false;
            const [rh = 0, rm = 0] = r.time.split(':').map(Number);
            return Math.abs(rh * 60 + rm - start) < 105; // 90 min stay + 15 min turnover
          });
          if (clash) return fail(`Double booking: ${clash.name} holds this table at ${time12(clash.time)}`);
        }
        const id = `r${d.reservations.length + 100}`;
        const code = `RSV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        d.reservations.push({ ...input, id, code, status: 'confirmed' });
        return { ok: true, id };
      }),

    toggleStaff: (staffId: string) =>
      run((d) => {
        const g = guard('staff:manage');
        if (g) return g;
        const st = d.staff.find((x) => x.id === staffId);
        if (!st) return fail('Not found');
        if (st.id === d.userId) return fail("You can't deactivate yourself");
        st.active = !st.active;
        return { ok: true };
      }),
  };

  return { s, me, can, actions, toast };
}

// ------------------------------------------------------------------ appearance
const PREF_KEY = 'ember-os:theme';
const loadPref = (): ThemePref => {
  if (Platform.OS !== 'web') return 'dark';
  try {
    const v = globalThis.localStorage?.getItem(PREF_KEY);
    return v === 'light' || v === 'system' || v === 'dark' ? v : 'dark';
  } catch {
    return 'dark';
  }
};
const savePref = (p: ThemePref) => {
  if (Platform.OS !== 'web') return; // native: kept for the session (persisted storage arrives with the API phase)
  try {
    globalThis.localStorage?.setItem(PREF_KEY, p);
  } catch {}
};

type Theme = { pref: ThemePref; mode: Mode; setPref: (p: ThemePref) => void };
type Store = ReturnType<typeof useStoreValue> & { theme: Theme };
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const v = useStoreValue();
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>(loadPref);
  const mode: Mode = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
  // Swap the palette before any child renders; every useStore() consumer re-renders with the new colours.
  applyTheme(mode);
  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    savePref(p);
  }, []);
  return <Ctx.Provider value={{ ...v, theme: { pref, mode, setPref } }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}

/** Re-render every `ms` so timers and "x min ago" stay live. */
export function useNow(ms = 15_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Run an action and surface its result as a toast. */
export function useAct() {
  const { toast } = useStore();
  return useCallback(
    (res: Result, okTitle?: string, okBody?: string) => {
      if (!res.ok) toast(res.error, 'error');
      else if (okTitle) toast(okTitle, 'ok', okBody);
      return res.ok;
    },
    [toast],
  );
}

export const minsSince = (t: number | undefined, now = Date.now()) => (t ? Math.max(0, Math.floor((now - t) / 60_000)) : 0);
export const orderTotal = (lines: OrderLine[]) => lines.reduce((a, l) => a + l.unitPrice * l.quantity, 0);
export { hhmm, todayIso };
export type { Bill, Result };

export function useTable(id: string | undefined) {
  const { s } = useStore();
  return useMemo(() => s.tables.find((t) => t.id === id), [s.tables, id]);
}
