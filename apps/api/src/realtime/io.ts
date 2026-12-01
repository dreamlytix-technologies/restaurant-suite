import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { REALTIME_EVENTS, hasPermission } from '@restaurant-os/shared';
import { verifyAccessToken, type AuthUser } from '../middleware/auth';
import { logger } from '../utils/logger';

let io: Server | undefined;

export const rooms = {
  restaurant: (rid: string) => `r:${rid}`,
  kitchen: (rid: string) => `r:${rid}:kitchen`,
  floor: (rid: string) => `r:${rid}:floor`, // waiters, reception, managers
  user: (uid: string) => `u:${uid}`,
};

/**
 * Socket.IO for the staff app. Every socket must present a valid staff access token; customers have none.
 * When running several API instances add @socket.io/redis-adapter so emits fan out across instances.
 */
export function initRealtime(server: HttpServer, corsOrigins: string[]) {
  io = new Server(server, { cors: { origin: corsOrigins }, serveClient: false });
  io.use((socket, next) => {
    try {
      const token = String(socket.handshake.auth?.token ?? '');
      socket.data.user = verifyAccessToken(token);
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });
  io.on('connection', (socket) => {
    const u = socket.data.user as AuthUser;
    void socket.join(rooms.restaurant(u.restaurantId));
    void socket.join(rooms.user(u.id));
    if (hasPermission(u.role, 'kitchen:read')) void socket.join(rooms.kitchen(u.restaurantId));
    if (hasPermission(u.role, 'tables:read')) void socket.join(rooms.floor(u.restaurantId));
    logger.debug({ user: u.id, role: u.role }, 'socket connected');
  });
  return io;
}

type EventName = (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];

/** Emits are best-effort; the database stays the source of truth and clients re-sync on reconnect. */
export function emit(room: string | string[], event: EventName, payload: unknown) {
  io?.to(room).emit(event, payload);
}

export function emitToRestaurant(restaurantId: string, event: EventName, payload: unknown) {
  emit(rooms.restaurant(restaurantId), event, payload);
}

export async function closeRealtime() {
  await io?.close();
  io = undefined;
}
