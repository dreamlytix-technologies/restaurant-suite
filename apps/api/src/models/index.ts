// All collections. Every tenant-owned document carries restaurantId so the platform can host many branches.
import { Schema, model, type InferSchemaType, type Types, type HydratedDocument } from 'mongoose';
import {
  BILL_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  RESERVATION_STATUSES,
  ROLES,
  TABLE_STATUSES,
} from '@restaurant-os/shared';

const ref = (name: string, required = true) => ({ type: Schema.Types.ObjectId, ref: name, required });

// ----------------------------------------------------------- Restaurant
const periodSchema = new Schema({ open: String, close: String }, { _id: false });
const restaurantSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    description: { type: String, default: '' },
    logoUrl: String,
    heroImageUrl: String,
    cuisine: { type: [String], default: [] },
    address: {
      line1: { type: String, required: true },
      line2: String,
      city: { type: String, required: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true },
      country: { type: String, default: 'India' },
    },
    geo: { lat: Number, lng: Number },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    whatsapp: String,
    social: { instagram: String, facebook: String },
    timezone: { type: String, default: 'Asia/Kolkata' },
    currency: { type: String, default: 'INR' },
    taxRateBps: { type: Number, default: 500, min: 0, max: 5000 },
    maxDiscountPercent: { type: Number, default: 20, min: 0, max: 100 },
    openingHours: {
      type: [{ day: { type: Number, min: 0, max: 6 }, closed: Boolean, periods: [periodSchema], _id: false }],
      default: [],
    },
    holidays: { type: [{ date: String, reason: String, _id: false }], default: [] },
    reservation: {
      slotIntervalMinutes: { type: Number, default: 30 },
      durationMinutes: { type: Number, default: 90 },
      bufferMinutes: { type: Number, default: 15 }, // turnover / cleaning gap after each booking
      minAdvanceMinutes: { type: Number, default: 60 },
      maxAdvanceDays: { type: Number, default: 3 },
      maxGuests: { type: Number, default: 12 },
      holdWindowMinutes: { type: Number, default: 45 }, // table shows as "reserved" this long before arrival
      autoConfirm: { type: Boolean, default: true },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
type RestaurantSchemaT = InferSchemaType<typeof restaurantSchema>;
export type RestaurantT = Omit<RestaurantSchemaT, 'address'> & {
  _id: Types.ObjectId;
  address: NonNullable<RestaurantSchemaT['address']>; // required by the schema
};
export const Restaurant = model('Restaurant', restaurantSchema);

// ---------------------------------------------------------------- Users
const userSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: String,
    role: { type: String, enum: ROLES, required: true },
    passwordHash: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: false },
    failedLoginCount: { type: Number, default: 0 },
    lockedUntil: Date,
    lastLoginAt: Date,
    tokenVersion: { type: Number, default: 0 }, // bump to revoke every session of this user
    pushTokens: { type: [{ token: String, platform: String, updatedAt: Date, _id: false }], default: [] },
  },
  { timestamps: true },
);
userSchema.index({ email: 1 }, { unique: true });
// one account per mobile number: staff sign in with an OTP sent to it
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });
userSchema.index({ restaurantId: 1, role: 1 });
export type UserT = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };
export const User = model('User', userSchema);

const refreshTokenSchema = new Schema(
  {
    userId: ref('User'),
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true }, // rotation chain; reuse of a rotated token revokes the family
    deviceName: String,
    ip: String,
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    replacedBy: String,
  },
  { timestamps: true },
);
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshTokenSchema.index({ userId: 1, family: 1 });
export const RefreshToken = model('RefreshToken', refreshTokenSchema);

/** Pending sign-in code. Only a keyed hash of the code is stored; Mongo deletes the record when it expires. */
const otpChallengeSchema = new Schema(
  {
    phone: { type: String, required: true },
    userId: ref('User'),
    codeHash: { type: String, required: true },
    tries: { type: Number, default: 0 },
    resendAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);
otpChallengeSchema.index({ phone: 1 }, { unique: true });
otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export type OtpChallengeT = InferSchemaType<typeof otpChallengeSchema> & { _id: Types.ObjectId };
export const OtpChallenge = model('OtpChallenge', otpChallengeSchema);

// --------------------------------------------------------------- Tables
const tableSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    number: { type: String, required: true, trim: true, uppercase: true }, // "T12"
    capacity: { type: Number, required: true, min: 1, max: 50 },
    minCapacity: { type: Number, default: 1, min: 1 },
    location: { type: String, default: 'Main Hall', trim: true }, // zone on the floor plan
    layout: { x: { type: Number, default: 0 }, y: { type: Number, default: 0 }, shape: { type: String, default: 'square' } },
    status: { type: String, enum: TABLE_STATUSES, default: 'available' },
    isReservable: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    // Live seating session — cleared when the table goes back to available
    session: {
      type: new Schema(
        {
          sessionId: { type: Schema.Types.ObjectId, required: true },
          reservationId: { type: Schema.Types.ObjectId, ref: 'Reservation' },
          customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
          customerName: String,
          guests: Number,
          waiterId: { type: Schema.Types.ObjectId, ref: 'User' },
          seatedAt: Date,
        },
        { _id: false },
      ),
      default: null,
    },
    statusChangedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
tableSchema.index({ restaurantId: 1, number: 1 }, { unique: true });
tableSchema.index({ restaurantId: 1, isActive: 1, capacity: 1 });
export type TableT = InferSchemaType<typeof tableSchema> & { _id: Types.ObjectId };
export const Table = model('Table', tableSchema);

// ------------------------------------------------------------ Customers
const customerSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: String,
    visitCount: { type: Number, default: 0 },
    noShowCount: { type: Number, default: 0 },
    lastVisitAt: Date,
    notes: String,
  },
  { timestamps: true },
);
customerSchema.index({ restaurantId: 1, phone: 1 }, { unique: true });
export const Customer = model('Customer', customerSchema);

// --------------------------------------------------------- Reservations
const reservationSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    code: { type: String, required: true }, // public reservation id, e.g. RSV-7K3QX9
    customerId: ref('Customer'),
    tableId: ref('Table'),
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: String,
    guests: { type: Number, required: true, min: 1 },
    date: { type: String, required: true }, // YYYY-MM-DD in restaurant timezone
    time: { type: String, required: true }, // HH:mm in restaurant timezone
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    status: { type: String, enum: RESERVATION_STATUSES, default: 'confirmed' },
    source: { type: String, enum: ['website', 'staff', 'phone', 'walk_in'], default: 'website' },
    specialRequests: { type: String, default: '' },
    internalNotes: { type: String, default: '' },
    arrivedAt: Date,
    seatedAt: Date,
    completedAt: Date,
    cancelledAt: Date,
    cancelReason: String,
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    statusHistory: {
      type: [{ status: String, at: Date, by: { type: Schema.Types.ObjectId, ref: 'User' }, _id: false }],
      default: [],
    },
  },
  { timestamps: true },
);
reservationSchema.index({ restaurantId: 1, code: 1 }, { unique: true });
reservationSchema.index({ restaurantId: 1, date: 1, status: 1 });
reservationSchema.index({ restaurantId: 1, startAt: 1 });
reservationSchema.index({ restaurantId: 1, phone: 1, startAt: 1 });
export type ReservationT = InferSchemaType<typeof reservationSchema> & { _id: Types.ObjectId };
export const Reservation = model('Reservation', reservationSchema);

/**
 * One document per (table, 15-minute slot) that is held.
 * The unique index is what makes double-booking impossible: two concurrent bookings that overlap on any
 * slot of the same table cannot both insert their lock rows, regardless of how many API instances run.
 */
const tableSlotLockSchema = new Schema({
  restaurantId: ref('Restaurant'),
  tableId: ref('Table'),
  slotStart: { type: Date, required: true },
  reservationId: { type: Schema.Types.ObjectId, ref: 'Reservation' },
  sessionId: { type: Schema.Types.ObjectId }, // walk-in seating hold
  createdAt: { type: Date, default: Date.now },
});
tableSlotLockSchema.index({ tableId: 1, slotStart: 1 }, { unique: true });
tableSlotLockSchema.index({ restaurantId: 1, slotStart: 1 });
tableSlotLockSchema.index({ reservationId: 1 });
tableSlotLockSchema.index({ sessionId: 1 });
// Locks in the past are useless; purge them two days after the slot.
tableSlotLockSchema.index({ slotStart: 1 }, { expireAfterSeconds: 60 * 60 * 48 });
export const TableSlotLock = model('TableSlotLock', tableSlotLockSchema);

// ----------------------------------------------------------------- Menu
const menuCategorySchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    name: { type: String, required: true, trim: true },
    description: String,
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
menuCategorySchema.index({ restaurantId: 1, name: 1 }, { unique: true });
export const MenuCategory = model('MenuCategory', menuCategorySchema);

const menuItemSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    categoryId: ref('MenuCategory'),
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    price: { type: Number, required: true, min: 0 }, // minor units
    imageUrl: String,
    isVeg: { type: Boolean, default: false },
    spiceLevel: { type: Number, default: 0, min: 0, max: 3 },
    isAvailable: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    tags: { type: [String], default: [] },
    prepMinutes: { type: Number, default: 15 },
    sortOrder: { type: Number, default: 0 },
    addOns: { type: [{ name: String, price: { type: Number, min: 0 }, isActive: { type: Boolean, default: true } }], default: [] },
  },
  { timestamps: true },
);
menuItemSchema.index({ restaurantId: 1, categoryId: 1, sortOrder: 1 });
menuItemSchema.index({ restaurantId: 1, name: 1 }, { unique: true });
export type MenuItemT = InferSchemaType<typeof menuItemSchema> & { _id: Types.ObjectId };
export const MenuItem = model('MenuItem', menuItemSchema);

// --------------------------------------------------------------- Orders
const orderItemSchema = new Schema(
  {
    menuItemId: ref('MenuItem'),
    name: { type: String, required: true }, // snapshot so later menu edits never change a past bill
    unitPrice: { type: Number, required: true }, // base + add-ons, minor units
    quantity: { type: Number, required: true, min: 1, max: 99 },
    addOns: { type: [{ name: String, price: Number, _id: false }], default: [] },
    notes: { type: String, default: '' },
    isVeg: Boolean,
    lineTotal: { type: Number, required: true },
  },
  { _id: true },
);

const orderSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    tokenNumber: { type: Number, required: true }, // #1048 — the order token
    tableId: ref('Table'),
    tableNumber: { type: String, required: true },
    sessionId: { type: Schema.Types.ObjectId, required: true },
    reservationId: { type: Schema.Types.ObjectId, ref: 'Reservation' },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    customerName: String,
    items: { type: [orderItemSchema], validate: (v: unknown[]) => v.length > 0 },
    notes: { type: String, default: '' },
    status: { type: String, enum: ORDER_STATUSES, default: 'new' },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    discountInfo: { type: { type: String, enum: ['percent', 'amount'] }, value: Number, approvedBy: Schema.Types.ObjectId },
    tax: { type: Number, required: true },
    total: { type: Number, required: true },
    waiterId: { type: Schema.Types.ObjectId, ref: 'User' },
    clientRequestId: String, // idempotency key from the device: retried submissions never create a 2nd order
    statusHistory: {
      type: [{ status: String, at: Date, by: { type: Schema.Types.ObjectId, ref: 'User' }, _id: false }],
      default: [],
    },
    cancelReason: String,
  },
  { timestamps: true },
);
orderSchema.index({ restaurantId: 1, tokenNumber: 1 }, { unique: true });
orderSchema.index(
  { restaurantId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } },
);
orderSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });
orderSchema.index({ sessionId: 1 });
export type OrderT = InferSchemaType<typeof orderSchema> & { _id: Types.ObjectId };
export const Order = model('Order', orderSchema);

// ------------------------------------------------------ Bills/Payments
const billSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    billNumber: { type: Number, required: true },
    tableId: ref('Table'),
    tableNumber: String,
    sessionId: { type: Schema.Types.ObjectId, required: true },
    reservationId: { type: Schema.Types.ObjectId, ref: 'Reservation' },
    customerName: String,
    orderIds: [{ type: Schema.Types.ObjectId, ref: 'Order' }],
    // manager discount on the whole bill; totals are recomputed from the order lines when set
    discountRule: { type: new Schema({ type: { type: String, enum: ['percent', 'amount'] }, value: Number }, { _id: false }), default: null },
    subtotal: Number,
    discount: Number,
    tax: Number,
    total: Number,
    status: { type: String, enum: BILL_STATUSES, default: 'unpaid' },
    payments: {
      type: [
        {
          method: { type: String, enum: PAYMENT_METHODS },
          amount: Number,
          reference: String,
          receivedBy: { type: Schema.Types.ObjectId, ref: 'User' },
          at: Date,
        },
      ],
      default: [],
    },
    paidAt: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
billSchema.index({ restaurantId: 1, billNumber: 1 }, { unique: true });
// at most one open bill per seating session
billSchema.index({ sessionId: 1 }, { unique: true, partialFilterExpression: { status: 'unpaid' } });
billSchema.index({ restaurantId: 1, status: 1, paidAt: -1 });
export const Bill = model('Bill', billSchema);

// ------------------------------------------------------------- Counters
// Atomic sequences (order tokens, bill numbers). findOneAndUpdate + $inc is atomic in MongoDB.
const counterSchema = new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } });
export const Counter = model('Counter', counterSchema);

// -------------------------------------------------------- Notifications
const notificationSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    audience: { type: String, enum: ['customer', 'staff'], required: true },
    channel: { type: String, enum: ['email', 'sms', 'whatsapp', 'push', 'in_app'], required: true },
    type: { type: String, required: true }, // reservation.confirmed, order.ready …
    to: String,
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    roles: [String],
    title: String,
    body: String,
    data: Schema.Types.Mixed,
    status: { type: String, enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
    error: String,
    readAt: Date,
  },
  { timestamps: true },
);
notificationSchema.index({ restaurantId: 1, audience: 1, createdAt: -1 });
export const Notification = model('Notification', notificationSchema);

// ------------------------------------------------------------ AuditLogs
const auditLogSchema = new Schema({
  restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant' },
  actorId: { type: Schema.Types.ObjectId, ref: 'User' },
  actorRole: String,
  action: { type: String, required: true }, // e.g. reservation.cancel, order.discount
  entity: { type: String, required: true },
  entityId: String,
  meta: Schema.Types.Mixed,
  ip: String,
  at: { type: Date, default: Date.now },
});
auditLogSchema.index({ restaurantId: 1, at: -1 });
auditLogSchema.index({ entity: 1, entityId: 1 });
export const AuditLog = model('AuditLog', auditLogSchema);

// ------------------------------------------------------ Contact message
const contactMessageSchema = new Schema(
  {
    restaurantId: ref('Restaurant'),
    name: String,
    email: String,
    phone: String,
    message: String,
    ip: String,
    handled: { type: Boolean, default: false },
  },
  { timestamps: true },
);
export const ContactMessage = model('ContactMessage', contactMessageSchema);

export type Doc<T> = HydratedDocument<T>;
