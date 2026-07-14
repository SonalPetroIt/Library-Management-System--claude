import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { getEmailChannel, getSmsChannel } from './channels';
import { parsePagination, paginated } from '../../lib/pagination';

export interface NotifyInput {
  type: string;
  channels: NotificationChannel[]; // per BRD §12 (Email and/or SMS)
  email?: string;
  phone?: string;
  memberId?: number;
  subject: string;
  body: string;
  relatedType?: string;
  relatedId?: string;
}

/**
 * Persists and dispatches a notification across the requested channels (§12).
 * Persistence happens regardless of delivery success so the record survives for
 * the audit trail and reports (A27). Never throws — notification failure must
 * not roll back a business transaction.
 */
export async function notify(input: NotifyInput): Promise<void> {
  for (const channel of input.channels) {
    const recipient = channel === 'EMAIL' ? input.email : input.phone;
    if (!recipient) continue;

    const record = await prisma.notification.create({
      data: {
        channel,
        type: input.type,
        recipient,
        memberId: input.memberId,
        subject: input.subject,
        body: input.body,
        relatedType: input.relatedType,
        relatedId: input.relatedId,
        status: NotificationStatus.PENDING,
      },
    });

    try {
      const result =
        channel === 'EMAIL'
          ? await getEmailChannel().send(recipient, input.subject, input.body)
          : await getSmsChannel().send(recipient, input.body);

      await prisma.notification.update({
        where: { id: record.id },
        data: {
          status: result.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
          error: result.error,
          sentAt: result.ok ? new Date() : null,
        },
      });
    } catch (e) {
      logger.error({ e, type: input.type }, 'Notification dispatch failed');
      await prisma.notification.update({
        where: { id: record.id },
        data: { status: NotificationStatus.FAILED, error: (e as Error).message },
      });
    }
  }
}

export const EMAIL_ONLY: NotificationChannel[] = ['EMAIL'];
export const EMAIL_SMS: NotificationChannel[] = ['EMAIL', 'SMS'];

export async function listNotifications(query: Record<string, unknown>) {
  const p = parsePagination(query);
  const where: Record<string, unknown> = {};
  if (query.memberId) where.memberId = Number(query.memberId);
  if (query.type) where.type = query.type;
  const [rows, total] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: p.skip, take: p.take }),
    prisma.notification.count({ where }),
  ]);
  return paginated(rows, total, p);
}
