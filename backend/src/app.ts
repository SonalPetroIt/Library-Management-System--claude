import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import path from 'path';
import { env } from './config/env';
import { logger } from './lib/logger';
import { notFoundHandler, errorHandler } from './middleware/error-handler';

import authRoutes from './modules/auth/auth.routes';
import usersRoutes from './modules/users/users.routes';
import membersRoutes from './modules/members/members.routes';
import booksRoutes from './modules/books/books.routes';
import transactionsRoutes from './modules/transactions/transactions.routes';
import reservationsRoutes from './modules/reservations/reservations.routes';
import requestsRoutes from './modules/requests/requests.routes';
import archiveRoutes from './modules/archive/archive.routes';
import reportsRoutes from './modules/reports/reports.routes';
import configRoutes from './modules/config/config.routes';
import auditRoutes from './modules/audit/audit.routes';
import adminRoutes from './modules/admin/admin.routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  if (!env.isTest) app.use(pinoHttp({ logger }));

  // Global rate limit (security hardening / abuse protection).
  app.use(rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));

  // Serve uploaded cover images (A31).
  app.use('/uploads', express.static(path.resolve(env.uploadDir)));

  const api = express.Router();
  api.get('/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

  api.use('/auth', authRoutes);
  api.use('/users', usersRoutes);
  api.use('/members', membersRoutes);
  api.use('/books', booksRoutes);
  api.use('/transactions', transactionsRoutes);
  api.use('/reservations', reservationsRoutes);
  api.use('/requests', requestsRoutes);
  api.use('/archive', archiveRoutes);
  api.use('/reports', reportsRoutes);
  api.use('/config', configRoutes);
  api.use('/', auditRoutes); // /audit, /notifications
  api.use('/admin', adminRoutes);

  app.use(env.apiPrefix, api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
