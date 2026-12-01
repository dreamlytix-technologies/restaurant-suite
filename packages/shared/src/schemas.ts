import { z } from 'zod';

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24h)');
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/** Accepts common formats, normalises to +<digits>. Defaults to India (+91) for 10-digit numbers. */
export const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-().]/g, ''))
  .transform((v) => (/^\d{10}$/.test(v) ? `+91${v}` : v.startsWith('00') ? `+${v.slice(2)}` : v))
  .refine((v) => /^\+?[1-9]\d{7,14}$/.test(v), 'Enter a valid phone number')
  .transform((v) => (v.startsWith('+') ? v : `+${v}`));

const safeText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    // strip control characters; HTML is escaped on render, never stored as markup
    .transform((v) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''));

export const availabilityQuerySchema = z.object({
  date: isoDate,
  guests: z.coerce.number().int().min(1).max(50),
});
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

export const publicReservationSchema = z.object({
  date: isoDate,
  time: hhmm,
  guests: z.coerce.number().int().min(1).max(50),
  tableId: objectId.optional().nullable(),
  name: safeText(80).pipe(z.string().min(2, 'Enter your name')),
  phone,
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(120),
  specialRequests: safeText(500).optional().default(''),
  // honeypot: real users never fill this
  website: z.string().max(0).optional(),
});
export type PublicReservationInput = z.input<typeof publicReservationSchema>;

export const cancelReservationSchema = z.object({ phone });

export const contactSchema = z.object({
  name: safeText(80).pipe(z.string().min(2)),
  email: z.string().trim().toLowerCase().email().max(120),
  phone: phone.optional(),
  message: safeText(2000).pipe(z.string().min(5, 'Message is too short')),
  website: z.string().max(0).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(1).max(200),
  deviceName: z.string().trim().max(80).optional(),
});

/** Staff sign-in, step 1: text a one-time code to this number. */
export const otpRequestSchema = z.object({ phone });

/** Staff sign-in, step 2: exchange the code for a session. */
export const otpVerifySchema = z.object({
  phone,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  deviceName: z.string().trim().max(80).optional(),
});

export const passwordPolicy = z
  .string()
  .min(10, 'At least 10 characters')
  .max(200)
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v), 'Use upper, lower case letters and a digit');
