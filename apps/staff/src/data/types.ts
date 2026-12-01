import type { Discount, Totals } from '@restaurant-os/shared/money';
import type { OrderStatus, PaymentMethod, ReservationStatus, Role, TableStatus } from '@restaurant-os/shared/constants';

/** phone: E.164, used for OTP sign-in. */
export type Staff = { id: string; name: string; role: Role; active: boolean; initials: string; shift: string; phone: string };

export type Table = {
  id: string;
  number: string;
  capacity: number;
  location: string;
  status: TableStatus;
  guests?: number;
  seatedAt?: number;
  waiterId?: string;
  reservationId?: string;
};

export type MenuItem = {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  price: number; // paise
  imageUrl?: string;
  isVeg: boolean;
  spiceLevel: number;
  isAvailable: boolean;
};
export type MenuCategory = { id: string; name: string };

export type OrderLine = { itemId: string; name: string; unitPrice: number; quantity: number; isVeg: boolean; note?: string };

export type Order = {
  id: string;
  token: number;
  tableId: string;
  status: OrderStatus;
  lines: OrderLine[];
  note?: string;
  waiterId: string;
  createdAt: number;
  statusAt: Partial<Record<OrderStatus, number>>;
};

export type Reservation = {
  id: string;
  code: string;
  name: string;
  phone: string;
  guests: number;
  date: string; // yyyy-mm-dd (restaurant local)
  time: string; // HH:mm
  tableId?: string;
  status: ReservationStatus;
  source: 'website' | 'phone' | 'walk-in';
  note?: string;
};

export type Bill = {
  id: string;
  number: string;
  tableId: string;
  orderIds: string[];
  discount: Discount | null;
  totals: Totals;
  status: 'unpaid' | 'paid' | 'void';
  method?: PaymentMethod;
  createdAt: number;
  paidAt?: number;
};

export type Toast = { id: number; title: string; body?: string; tone: 'info' | 'ok' | 'warn' | 'error' };

export type State = {
  userId: string | null;
  staff: Staff[];
  tables: Table[];
  categories: MenuCategory[];
  menu: MenuItem[];
  orders: Order[];
  reservations: Reservation[];
  bills: Bill[];
  nextToken: number;
  nextBill: number;
  taxRateBps: number;
  toasts: Toast[];
};
