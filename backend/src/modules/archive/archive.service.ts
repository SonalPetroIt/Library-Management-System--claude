import { BookStatus, IssueStatus, ReservationStatus } from '@prisma/client';
import { prisma, Tx } from '../../lib/prisma';
import { NotFoundError, BusinessRuleError, BadRequestError } from '../../lib/errors';
import { AuthUser } from '../../types/express';
import { parsePagination, paginated } from '../../lib/pagination';
import { recordAudit } from '../audit/audit.service';
import { ARCHIVE_REASONS } from '../../config/defaults';

/** BR-08 — a book with active issues or reservations cannot be archived. */
async function assertArchivable(client: Tx | typeof prisma, bookId: number) {
  const activeIssues = await client.issueTransaction.count({ where: { bookId, status: IssueStatus.ISSUED } });
  if (activeIssues > 0) throw new BusinessRuleError('Book has active issues and cannot be archived until returned.');
  const activeReservations = await client.reservation.count({
    where: { bookId, status: { in: [ReservationStatus.ACTIVE, ReservationStatus.AVAILABLE] } },
  });
  if (activeReservations > 0) throw new BusinessRuleError('Book has active reservations and cannot be archived until released.');
}

/** §10.5 manual archive by a Librarian/Admin. */
export async function archiveBook(id: number, reason: string, notes: string | undefined, actor: AuthUser, ip?: string) {
  const book = await prisma.book.findUnique({ where: { id } });
  if (!book) throw new NotFoundError('Book not found');
  if (book.status === BookStatus.ARCHIVED) throw new BusinessRuleError('Book is already archived');
  if (!ARCHIVE_REASONS.includes(reason)) throw new BadRequestError('Invalid archive reason');
  if (reason === 'Other' && (!notes || notes.trim().length === 0)) {
    throw new BadRequestError('Notes are required when reason is "Other"'); // §10.5 step 4
  }
  await assertArchivable(prisma, id);

  return prisma.$transaction(async (tx) => {
    const u = await tx.book.update({
      where: { id },
      data: {
        status: BookStatus.ARCHIVED, archiveDate: new Date(),
        archiveReason: reason, archiveNotes: notes, archivedBy: `${actor.role}:${actor.email}`,
      },
    });
    await recordAudit({ actor, action: 'BOOK_ARCHIVE', entityType: 'Book', entityId: book.code, oldValues: { status: book.status }, newValues: { status: 'ARCHIVED', reason, notes }, ipAddress: ip }, tx);
    return u;
  });
}

/** §10.6 restore — Admin only (BR-10). */
export async function restoreBook(id: number, justification: string, actor: AuthUser, ip?: string) {
  const book = await prisma.book.findUnique({ where: { id } });
  if (!book) throw new NotFoundError('Book not found');
  if (book.status !== BookStatus.ARCHIVED) throw new BusinessRuleError('Only archived books can be restored');
  if (!justification || justification.trim().length === 0) throw new BadRequestError('Justification is required');

  return prisma.$transaction(async (tx) => {
    const u = await tx.book.update({
      where: { id },
      data: { status: BookStatus.ACTIVE, archiveDate: null, archiveReason: null, archiveNotes: null, archivedBy: null },
    });
    await recordAudit({ actor, action: 'BOOK_RESTORE', entityType: 'Book', entityId: book.code, newValues: { justification }, ipAddress: ip }, tx);
    return u;
  });
}

export async function listArchived(query: Record<string, unknown>) {
  const p = parsePagination(query);
  const where: Record<string, unknown> = { status: BookStatus.ARCHIVED };
  if (query.q) {
    const q = String(query.q);
    where.OR = [{ title: { contains: q, mode: 'insensitive' } }, { authors: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }];
  }
  const [rows, total] = await Promise.all([
    prisma.book.findMany({ where, orderBy: { archiveDate: 'desc' }, skip: p.skip, take: p.take }),
    prisma.book.count({ where }),
  ]);
  return paginated(rows, total, p);
}

/** Used by the scheduled auto-archive job (§10.4). Returns whether it archived. */
export async function autoArchiveBook(bookId: number): Promise<boolean> {
  try {
    await assertArchivable(prisma, bookId);
  } catch {
    return false; // ineligible → flagged by the job
  }
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book || book.status !== BookStatus.ACTIVE) return false;

  await prisma.$transaction(async (tx) => {
    await tx.book.update({
      where: { id: bookId },
      data: { status: BookStatus.ARCHIVED, archiveDate: new Date(), archiveReason: 'Auto: age ≥ threshold', archivedBy: 'SYSTEM' },
    });
    await recordAudit({ actor: null, action: 'BOOK_ARCHIVE_AUTO', entityType: 'Book', entityId: book.code, newValues: { reason: 'Auto: age' } }, tx);
  });
  return true;
}
