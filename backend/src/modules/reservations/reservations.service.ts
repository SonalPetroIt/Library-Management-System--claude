import { addDays } from 'date-fns';
import { BookStatus, ReservationStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { nextCode, CODE_PREFIX } from '../../lib/ids';
import { NotFoundError, BusinessRuleError, ConflictError } from '../../lib/errors';
import { AuthUser } from '../../types/express';
import { parsePagination, paginated } from '../../lib/pagination';
import { getNumber } from '../config/config.service';
import { recordAudit } from '../audit/audit.service';
import { notify, EMAIL_SMS } from '../notifications/notifications.service';

/** Place a reservation (§8.11 E1). FIFO queue per book (A20). */
export async function createReservation(memberId: number, bookId: number, actor: AuthUser, ip?: string) {
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) throw new NotFoundError('Book not found');
  if (book.status !== BookStatus.ACTIVE) throw new BusinessRuleError('Only active books can be reserved');

  const existing = await prisma.reservation.findFirst({
    where: { bookId, memberId, status: { in: [ReservationStatus.ACTIVE, ReservationStatus.AVAILABLE] } },
  });
  if (existing) throw new ConflictError('You already have an active reservation for this book');

  const reservation = await prisma.$transaction(async (tx) => {
    const last = await tx.reservation.findFirst({
      where: { bookId, status: { in: [ReservationStatus.ACTIVE, ReservationStatus.AVAILABLE] } },
      orderBy: { queuePosition: 'desc' },
    });
    const queuePosition = (last?.queuePosition ?? 0) + 1;
    const code = await nextCode(tx, CODE_PREFIX.RESERVATION);
    const r = await tx.reservation.create({
      data: { code, memberId, bookId, queuePosition, status: ReservationStatus.ACTIVE },
    });
    await recordAudit({ actor, action: 'RESERVATION_CREATE', entityType: 'Reservation', entityId: r.code, newValues: { bookId, queuePosition }, ipAddress: ip }, tx);
    return r;
  });
  return reservation;
}

export async function listReservations(query: Record<string, unknown>, memberScope?: number) {
  const p = parsePagination(query);
  const where: Record<string, unknown> = {};
  if (memberScope) where.memberId = memberScope;
  else if (query.memberId) where.memberId = Number(query.memberId);
  if (query.bookId) where.bookId = Number(query.bookId);
  if (query.status) where.status = query.status;

  const [rows, total] = await Promise.all([
    prisma.reservation.findMany({
      where, include: { book: { select: { code: true, title: true, authors: true } }, member: { select: { code: true, fullName: true } } },
      orderBy: [{ bookId: 'asc' }, { queuePosition: 'asc' }], skip: p.skip, take: p.take,
    }),
    prisma.reservation.count({ where }),
  ]);
  return paginated(rows, total, p);
}

export async function cancelReservation(id: number, actor: AuthUser, ip?: string) {
  const r = await prisma.reservation.findUnique({ where: { id } });
  if (!r) throw new NotFoundError('Reservation not found');
  if (actor.role === 'MEMBER' && r.memberId !== actor.memberId) throw new BusinessRuleError('You can only cancel your own reservations');
  if (!([ReservationStatus.ACTIVE, ReservationStatus.AVAILABLE] as ReservationStatus[]).includes(r.status)) {
    throw new BusinessRuleError('Only active reservations can be cancelled');
  }
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.reservation.update({ where: { id }, data: { status: ReservationStatus.CANCELLED } });
    await recordAudit({ actor, action: 'RESERVATION_CANCEL', entityType: 'Reservation', entityId: r.code, ipAddress: ip }, tx);
    return u;
  });
  // fill the freed slot if a copy is available
  await promoteReservationsForBook(r.bookId);
  return updated;
}

/**
 * When a copy becomes available, earmark it for the front-of-queue reservation
 * and notify the member (A20, §12 "Reservation available"). Idempotent.
 */
export async function promoteReservationsForBook(bookId: number) {
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book || book.availableCopies <= 0) return;

  // already-earmarked reservations consume availability
  const earmarked = await prisma.reservation.count({ where: { bookId, status: ReservationStatus.AVAILABLE } });
  if (earmarked >= book.availableCopies) return;

  const next = await prisma.reservation.findFirst({
    where: { bookId, status: ReservationStatus.ACTIVE },
    orderBy: { queuePosition: 'asc' },
    include: { member: { include: { user: true } } },
  });
  if (!next) return;

  const holdDays = await getNumber('reservationHoldDays', 3);
  const expiresAt = addDays(new Date(), holdDays);
  await prisma.reservation.update({
    where: { id: next.id },
    data: { status: ReservationStatus.AVAILABLE, availableAt: new Date(), expiresAt },
  });

  await notify({
    type: 'RESERVATION_AVAILABLE',
    channels: EMAIL_SMS,
    email: next.member.email,
    phone: next.member.phone,
    memberId: next.memberId,
    subject: `Reserved book now available: ${book.title}`,
    body: `Good news! "${book.title}" (${book.code}) is now available. Please collect it by ${expiresAt.toLocaleDateString('en-GB')} or the hold will pass to the next member.`,
    relatedType: 'Book',
    relatedId: book.code,
  });
}

/** Mark a member's reservation for a book as fulfilled (called when we issue it to them). */
export async function fulfillReservation(tx: typeof prisma | Parameters<Parameters<typeof prisma.$transaction>[0]>[0], memberId: number, bookId: number) {
  const r = await tx.reservation.findFirst({
    where: { bookId, memberId, status: { in: [ReservationStatus.ACTIVE, ReservationStatus.AVAILABLE] } },
    orderBy: { queuePosition: 'asc' },
  });
  if (r) await tx.reservation.update({ where: { id: r.id }, data: { status: ReservationStatus.FULFILLED } });
}
