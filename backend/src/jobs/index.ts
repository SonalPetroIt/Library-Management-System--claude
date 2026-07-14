import cron from 'node-cron';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { runArchiveJob } from './archive.job';
import { runOverdueJob } from './overdue.job';

/** Registers cron jobs (§10.4 daily 02:00 archive; §8.10 overdue sweep). */
export function startJobs() {
  if (!env.jobs.enabled) {
    logger.info('Scheduled jobs disabled (ENABLE_JOBS=false)');
    return;
  }
  cron.schedule(env.jobs.archiveCron, () => {
    runArchiveJob().catch((e) => logger.error({ e }, 'archive-job failed'));
  }, { timezone: env.timezone });

  cron.schedule(env.jobs.overdueCron, () => {
    runOverdueJob().catch((e) => logger.error({ e }, 'overdue-job failed'));
  }, { timezone: env.timezone });

  logger.info({ archive: env.jobs.archiveCron, overdue: env.jobs.overdueCron, tz: env.timezone }, 'Scheduled jobs registered');
}
