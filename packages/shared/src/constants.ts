// Single source of truth for roles, permissions and status machines.
// Imported by the API (enforcement), the website and the staff app (UI hints).

export const ROLES = ['admin', 'manager', 'reception', 'waiter', 'kitchen'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'dashboard:read',
  'restaurant:read',
  'restaurant:update',
  'tables:read',
  'tables:manage', // create / edit / deactivate tables
  'tables:operate', // seat guests, change live status
  'reservations:read',
  'reservations:manage',
  'menu:read',
  'menu:manage',
  'menu:availability', // toggle item availability (kitchen can mark sold-out)
  'orders:read',
  'orders:create',
  'orders:serve',
  'orders:discount',
  'orders:cancel',
  'kitchen:read',
  'kitchen:update',
  'billing:read',
  'billing:manage',
  'staff:read',
  'staff:manage',
  'reports:read',
  'audit:read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL = PERMISSIONS;

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: ALL,
  // Managers hold every permission; which *roles* they may manage is narrowed by MANAGEABLE_ROLES.
  manager: ALL,
  reception: [
    'dashboard:read',
    'restaurant:read',
    'tables:read',
    'tables:operate',
    'reservations:read',
    'reservations:manage',
    'menu:read',
    'orders:read',
    'orders:create',
    'billing:read',
    'billing:manage',
  ],
  waiter: [
    'dashboard:read',
    'restaurant:read',
    'tables:read',
    'tables:operate',
    'reservations:read',
    'menu:read',
    'orders:read',
    'orders:create',
    'orders:serve',
    'billing:read',
  ],
  kitchen: ['restaurant:read', 'menu:read', 'menu:availability', 'kitchen:read', 'kitchen:update', 'orders:read'],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/** Roles a given role is allowed to create / edit. Admin manages everyone; manager manages floor + kitchen. */
export const MANAGEABLE_ROLES: Record<Role, readonly Role[]> = {
  admin: ROLES,
  manager: ['reception', 'waiter', 'kitchen'],
  reception: [],
  waiter: [],
  kitchen: [],
};

// ---------------------------------------------------------------- tables
// Stored status. "reserved" is *derived* (available + reservation starting within the hold window)
// so that a booking for next week never blocks the table today.
export const TABLE_STATUSES = ['available', 'occupied', 'bill_pending', 'cleaning', 'maintenance'] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

export const TABLE_DISPLAY_STATUSES = [...TABLE_STATUSES, 'reserved'] as const;
export type TableDisplayStatus = (typeof TABLE_DISPLAY_STATUSES)[number];

export const TABLE_TRANSITIONS: Record<TableStatus, readonly TableStatus[]> = {
  available: ['occupied', 'cleaning', 'maintenance'],
  occupied: ['bill_pending', 'available'], // -> available only when the session has no orders
  bill_pending: ['cleaning', 'occupied'], // -> occupied re-opens the bill to add items
  cleaning: ['available', 'maintenance'],
  maintenance: ['available'],
};

// ---------------------------------------------------------- reservations
export const RESERVATION_STATUSES = [
  'pending',
  'confirmed',
  'arrived',
  'seated',
  'completed',
  'cancelled',
  'no_show',
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const RESERVATION_TRANSITIONS: Record<ReservationStatus, readonly ReservationStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['arrived', 'seated', 'cancelled', 'no_show'],
  arrived: ['seated', 'cancelled', 'no_show'],
  seated: ['completed'],
  completed: [],
  cancelled: [],
  no_show: [],
};

/** Statuses that hold a table (their slot locks must exist). */
export const ACTIVE_RESERVATION_STATUSES: readonly ReservationStatus[] = ['pending', 'confirmed', 'arrived', 'seated'];

// ---------------------------------------------------------------- orders
export const ORDER_STATUSES = ['new', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ['accepted', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served'],
  served: ['completed'],
  completed: [],
  cancelled: [],
};

/** Orders the kitchen still has to act on. */
export const KITCHEN_ACTIVE_STATUSES: readonly OrderStatus[] = ['new', 'accepted', 'preparing', 'ready'];
/** Orders whose token is still "live". */
export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = ['new', 'accepted', 'preparing', 'ready', 'served'];

/** Which permission a user needs to move an order INTO a status. */
export const ORDER_STATUS_PERMISSION: Record<OrderStatus, Permission> = {
  new: 'orders:create',
  accepted: 'kitchen:update',
  preparing: 'kitchen:update',
  ready: 'kitchen:update',
  served: 'orders:serve',
  completed: 'billing:manage',
  cancelled: 'orders:cancel',
};

// --------------------------------------------------------------- billing
export const BILL_STATUSES = ['unpaid', 'paid', 'void'] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];
export const PAYMENT_METHODS = ['cash', 'card', 'upi', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function canTransition<S extends string>(map: Record<S, readonly S[]>, from: S, to: S): boolean {
  return map[from]?.includes(to) ?? false;
}

// ------------------------------------------------------------- realtime
export const REALTIME_EVENTS = {
  tableUpdated: 'table.updated',
  reservationCreated: 'reservation.created',
  reservationUpdated: 'reservation.updated',
  orderCreated: 'order.created',
  orderUpdated: 'order.updated',
  orderReady: 'order.ready',
  billUpdated: 'bill.updated',
  dashboardInvalidate: 'dashboard.invalidate',
  notification: 'notification',
} as const;
