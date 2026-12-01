// Pluggable notification delivery. Channels without credentials are recorded as "skipped",
// so the booking flow never depends on e-mail/SMS being configured.
import nodemailer, { type Transporter } from 'nodemailer';
import { REALTIME_EVENTS, type Role } from '@restaurant-os/shared';
import { env } from '../config/env';
import { Notification } from '../models';
import { emit, rooms } from '../realtime/io';
import { logger } from '../utils/logger';

let transporter: Transporter | null | undefined;
function mailer(): Transporter | null {
  if (transporter !== undefined) return transporter;
  const e = env();
  transporter =
    e.SMTP_HOST && e.SMTP_FROM
      ? nodemailer.createTransport({
          host: e.SMTP_HOST,
          port: e.SMTP_PORT,
          secure: e.SMTP_PORT === 465,
          auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined,
        })
      : null;
  return transporter;
}

async function sendTwilio(channel: 'sms' | 'whatsapp', to: string, body: string): Promise<'sent' | 'skipped'> {
  const e = env();
  const from = channel === 'sms' ? e.TWILIO_SMS_FROM : e.TWILIO_WHATSAPP_FROM;
  if (!e.TWILIO_ACCOUNT_SID || !e.TWILIO_AUTH_TOKEN || !from) return 'skipped';
  const prefix = channel === 'whatsapp' ? 'whatsapp:' : '';
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${e.TWILIO_ACCOUNT_SID}:${e.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: `${prefix}${to}`, From: `${prefix}${from}`, Body: body }),
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}`);
  return 'sent';
}

/** Plain SMS (sign-in codes). Returns 'skipped' when no SMS provider is configured. */
export const sendSms = (to: string, body: string) => sendTwilio('sms', to, body);

interface CustomerMessage {
  restaurantId: string;
  type: string;
  email?: string;
  phone?: string;
  subject: string;
  text: string;
  html?: string;
  data?: Record<string, unknown>;
}

/** Customer notifications: e-mail + SMS + WhatsApp, each recorded in the notifications collection. */
export async function notifyCustomer(m: CustomerMessage) {
  const jobs: Array<{ channel: 'email' | 'sms' | 'whatsapp'; to?: string; run: () => Promise<'sent' | 'skipped'> }> = [
    {
      channel: 'email',
      to: m.email,
      run: async () => {
        const t = mailer();
        if (!t || !m.email) return 'skipped';
        await t.sendMail({ from: env().SMTP_FROM, to: m.email, subject: m.subject, text: m.text, html: m.html });
        return 'sent';
      },
    },
    { channel: 'sms', to: m.phone, run: () => (m.phone ? sendTwilio('sms', m.phone, m.text) : Promise.resolve('skipped')) },
    {
      channel: 'whatsapp',
      to: m.phone,
      run: () => (m.phone ? sendTwilio('whatsapp', m.phone, m.text) : Promise.resolve('skipped')),
    },
  ];
  await Promise.all(
    jobs.map(async (j) => {
      let status: 'sent' | 'skipped' | 'failed' = 'skipped';
      let error: string | undefined;
      try {
        status = await j.run();
      } catch (err) {
        status = 'failed';
        error = (err as Error).message;
        logger.warn({ err, channel: j.channel, type: m.type }, 'customer notification failed');
      }
      await Notification.create({
        restaurantId: m.restaurantId,
        audience: 'customer',
        channel: j.channel,
        type: m.type,
        to: j.to,
        title: m.subject,
        body: m.text,
        data: m.data,
        status,
        error,
      }).catch((err) => logger.error({ err }, 'notification log failed'));
    }),
  );
}

interface StaffMessage {
  restaurantId: string;
  type: string; // reservation.new, reservation.arrived, order.new, order.ready, table.attention
  title: string;
  body: string;
  roles?: Role[]; // omit = everyone on the floor
  userId?: string;
  data?: Record<string, unknown>;
}

/**
 * Staff notifications: instant in-app delivery over the socket, persisted for the notification inbox.
 * Push (FCM) is added with the Android app in Phase 3: it reads users.pushTokens and sends the same payload.
 */
export async function notifyStaff(m: StaffMessage) {
  const doc = await Notification.create({
    restaurantId: m.restaurantId,
    audience: 'staff',
    channel: 'in_app',
    type: m.type,
    userId: m.userId,
    roles: m.roles,
    title: m.title,
    body: m.body,
    data: m.data,
    status: 'sent',
  }).catch((err) => {
    logger.error({ err }, 'staff notification log failed');
    return null;
  });
  const payload = { id: doc?._id?.toString(), type: m.type, title: m.title, body: m.body, roles: m.roles, data: m.data };
  emit(m.userId ? rooms.user(m.userId) : rooms.restaurant(m.restaurantId), REALTIME_EVENTS.notification, payload);
}
