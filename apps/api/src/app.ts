import compression from 'compression';
import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { globalLimiter } from './middleware/rateLimit';
import { authRouter } from './modules/auth.routes';
import { auditRouter, dashboardRouter } from './modules/dashboard.routes';
import { menuRouter } from './modules/menu.routes';
import { billsRouter, kitchenRouter, ordersRouter } from './modules/orders.routes';
import { publicRouter } from './modules/public.routes';
import { reservationsRouter } from './modules/reservations.routes';
import { restaurantRouter } from './modules/restaurant.routes';
import { staffRouter } from './modules/staff.routes';
import { tablesRouter } from './modules/tables.routes';
import { logger } from './utils/logger';

export function createApp() {
  const e = env();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', e.TRUST_PROXY); // correct client IPs behind the website proxy / load balancer

  app.use(helmet());
  app.use(
    cors({
      origin: e.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));
  if (e.NODE_ENV !== 'test') app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' } }));
  app.use(globalLimiter);

  app.get('/health', (_req, res) => {
    const db = mongoose.connection.readyState === 1;
    res.status(db ? 200 : 503).json({ ok: db, db: db ? 'up' : 'down', uptime: Math.round(process.uptime()) });
  });

  const v1 = Router();
  v1.use('/public', publicRouter);
  v1.use('/auth', authRouter);

  // ---- everything below is staff-only
  const staff = Router();
  staff.use(requireAuth);
  staff.use('/restaurant', restaurantRouter);
  staff.use('/tables', tablesRouter);
  staff.use('/reservations', reservationsRouter);
  staff.use('/menu', menuRouter);
  staff.use('/orders', ordersRouter);
  staff.use('/kitchen', kitchenRouter);
  staff.use('/bills', billsRouter);
  staff.use('/staff', staffRouter);
  staff.use('/dashboard', dashboardRouter);
  staff.use('/audit-logs', auditRouter);
  v1.use(staff);

  app.use('/api/v1', v1);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
