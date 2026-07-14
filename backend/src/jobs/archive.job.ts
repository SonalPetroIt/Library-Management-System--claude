import { subYears } from 'date-fns';
import { BookStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { env } from '../config/env';
import { getNumber } from '../modules/config/config.service';
import { autoArchiveBook } from '../modules/archive/archive.service';
import { notify, EMAIL_ONLY } from '../modules/notifications/notifications.service';

/**
 * Daily auto-archive job (§10.4). Archives ACTIVE books older than the configured
 * age threshold (BR-07), skipping any with active issues/reservations, then emails
 * a Daily Archive Report to Admin + Head Librarian (§10.4 step 5).
 */
export async function runArchiveJob(): Promise<{ archived: string[]; flagged: string[]; skipped: string[] }> {
  const startedAt = new Date();
  logger.info('[archive-job] started');

  const ageYears = await getNumber('archiveAgeYears', 10);
  const cutoff = subYears(new Date(), ageYears);

  const candidates = await prisma.book.findMany({
    where: { status: BookStatus.ACTIVE, acquisitionDate: { lte: cutoff } },
    select: { id: true, code: true, title: true },
  });

  const archived: string[] = [];
  const flagged: string[] = [];
  const skipped: string[] = [];

  for (const c of candidates) {
    try {
      const ok = await autoArchiveBook(c.id);
      if (ok) archived.push(c.code);
      else flagged.push(c.code); // ineligible (active issue/reservation) → retry next run
    } catch (e) {
      logger.error({ e, book: c.code }, '[archive-job] error archiving');
      skipped.push(c.code);
    }
  }

  const report = [
    `Daily Archive Report — ${startedAt.toISOString()}`,
    `Age threshold: ${ageYears} years (acquired on/before ${cutoff.toDateString()})`,
    `Candidates: ${candidates.length}`,
    `Archived (${archived.length}): ${archived.join(', ') || 'none'}`,
    `Flagged/ineligible (${flagged.length}): ${flagged.join(', ') || 'none'}`,
    `Skipped/errors (${skipped.length}): ${skipped.join(', ') || 'none'}`,
  ].join('\n');

  for (const recipient of env.notifications.archiveReportRecipients) {
    await notify({
      type: 'DAILY_ARCHIVE_REPORT', channels: EMAIL_ONLY, email: recipient,
      subject: `Daily Archive Report — ${archived.length} archived`, body: report,
      relatedType: 'Job', relatedId: 'archive',
    });
  }

  logger.info({ archived: archived.length, flagged: flagged.length, skipped: skipped.length }, '[archive-job] finished');
  return { archived, flagged, skipped };
}
