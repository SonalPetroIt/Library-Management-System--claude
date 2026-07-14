import { differenceInCalendarDays, addDays, startOfDay, endOfDay } from 'date-fns';
import { IssueStatus, MemberStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { getNumber } from '../modules/config/config.service';
import { recordAudit } from '../modules/audit/audit.service';
import { notify, EMAIL_SMS } from '../modules/notifications/notifications.service';

/**
 * Daily overdue job (§8.10):
 *  - due-date reminder N days before (default 3),
 *  - overdue reminders on day 1, 7, 14 past due,
 *  - auto-suspend members overdue beyond the configured threshold (default 30).
 */
export async function runOverdueJob(): Promise<{ reminders: number; overdueReminders: number; suspended: number }> {
  logger.info('[overdue-job] started');
  const today = new Date();
  const reminderDaysBefore = await getNumber('dueReminderDaysBefore', 3);
  const suspensionDays = await getNumber('overdueSuspensionDays', 30);

  let reminders = 0;
  let overdueReminders = 0;
  let suspended = 0;

  // 1. Upcoming-due reminders (§12 "Due date reminder (3 days before)")
  const dueSoonTarget = addDays(today, reminderDaysBefore);
  const dueSoon = await prisma.issueTransaction.findMany({
    where: { status: IssueStatus.ISSUED, dueDate: { gte: startOfDay(dueSoonTarget), lte: endOfDay(dueSoonTarget) } },
    include: { book: true, member: true },
  });
  for (const t of dueSoon) {
    await notify({
      type: 'DUE_REMINDER', channels: EMAIL_SMS, email: t.member.email, phone: t.member.phone, memberId: t.memberId,
      subject: `Reminder: "${t.book.title}" due in ${reminderDaysBefore} days`,
      body: `"${t.book.title}" (${t.book.code}) is due on ${t.dueDate?.toLocaleDateString('en-GB')}. Please return or renew it in time to avoid a fine.`,
      relatedType: 'IssueTransaction', relatedId: t.code,
    });
    reminders++;
  }

  // 2. Overdue reminders on day 1/7/14 + auto-suspension
  const overdue = await prisma.issueTransaction.findMany({
    where: { status: IssueStatus.ISSUED, dueDate: { lt: startOfDay(today) } },
    include: { book: true, member: true },
  });

  const memberMaxOverdue = new Map<number, number>();

  for (const t of overdue) {
    const daysOverdue = differenceInCalendarDays(today, t.dueDate!);
    memberMaxOverdue.set(t.memberId, Math.max(memberMaxOverdue.get(t.memberId) ?? 0, daysOverdue));

    if ([1, 7, 14].includes(daysOverdue)) {
      await notify({
        type: 'OVERDUE_REMINDER', channels: EMAIL_SMS, email: t.member.email, phone: t.member.phone, memberId: t.memberId,
        subject: `Overdue: "${t.book.title}" (${daysOverdue} day(s))`,
        body: `"${t.book.title}" (${t.book.code}) is ${daysOverdue} day(s) overdue. A fine is accruing. Please return it as soon as possible.`,
        relatedType: 'IssueTransaction', relatedId: t.code,
      });
      overdueReminders++;
    }
  }

  // 3. Auto-suspend beyond threshold
  for (const [memberId, maxOverdue] of memberMaxOverdue) {
    if (maxOverdue >= suspensionDays) {
      const member = await prisma.member.findUnique({ where: { id: memberId } });
      if (member && member.status === MemberStatus.ACTIVE) {
        await prisma.$transaction(async (tx) => {
          await tx.member.update({ where: { id: memberId }, data: { status: MemberStatus.SUSPENDED, suspendedReason: `Overdue > ${suspensionDays} days` } });
          await tx.user.update({ where: { id: member.userId }, data: { isActive: false } });
          await recordAudit({ actor: null, action: 'MEMBER_AUTO_SUSPEND', entityType: 'Member', entityId: member.code, newValues: { reason: `Overdue ${maxOverdue}d` } }, tx);
        });
        await notify({
          type: 'ACCOUNT_SUSPENDED', channels: EMAIL_SMS, email: member.email, phone: member.phone, memberId,
          subject: 'Your library account has been suspended',
          body: `Your account has been suspended because a book is more than ${suspensionDays} days overdue. Please return overdue items and clear any fines to restore borrowing privileges.`,
          relatedType: 'Member', relatedId: member.code,
        });
        suspended++;
      }
    }
  }

  logger.info({ reminders, overdueReminders, suspended }, '[overdue-job] finished');
  return { reminders, overdueReminders, suspended };
}
