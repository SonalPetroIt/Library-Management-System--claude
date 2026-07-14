import fs from 'fs';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { startJobs } from './jobs';

async function bootstrap() {
  // ensure upload dir exists (A31)
  fs.mkdirSync(env.uploadDir, { recursive: true });

  await prisma.$connect();
  logger.info('Database connected');

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info(`LMS API listening on http://localhost:${env.port}${env.apiPrefix}`);
  });

  startJobs();

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received — shutting down`);
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((e) => {
  logger.error({ e }, 'Failed to start server');
  process.exit(1);
});
