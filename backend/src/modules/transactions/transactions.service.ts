import { IssueStatus, FineStatus, ReturnCondition, PaymentMode, Role, BookStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { nextCode, CODE_PREFIX } from '../../lib/ids';
import { NotFoundError, BusinessRuleError, ForbiddenError, BadRequestError } from '../../lib/errors';
import { AuthUser } from '../../types/express';
import { parsePagination, paginated } from '../../lib/pagination';
import { getNumber, getString } from '../config/config.service';
import { recordAudit } from '../audit/audit.service';
import { notify, EMAIL_ONLY, EMAIL_SMS } from '../notifications/notifications.service';
import { runEligibilityChecks } from './eligibility';
import { calculateFine, calculateLostCharge, calculateDamageCharge } from './fines';
import { promoteReservationsForBook, fulfillReservation } from '../reservations/reservations.service';

function fmt(d: Date) {
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

async function loadMemberWithContacts(memberId: number) {
  const m = await prisma.member.findUnique({ where: { id: memberId } });
  if (!m) throw new NotFoundError('Member not found');
  return m;
}

/**
 * Step 1 §8.5 — create an issue request (Pending Approval). Members request their
 * own; staff may request on behalf of a member (counter flow). A rejected request
 * is never overwritten; resubmission creates a fresh row (§8.7.3).
 */
export async function requestIssue(bookId: number, actor: AuthUser, memberIdParam?: number, ip?: string) {
  let memberId: number;
  if (actor.role === Role.MEMBER) {
    if (!actor.memberId) throw new ForbiddenError('No member profile linked to this account');
    memberId = actor.memberId;
  } else {
    if (!memberIdParam) throw new BadRequestError('memberId is required when staff create an issue request');
    memberId = memberIdParam;
  }

  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) throw new NotFoundError('Book not found');

  const txn = await prisma.$transaction(async (tx) => {
    const code = await nextCode(tx, CODE_PREFIX.TRANSACTION);
    const created = await tx.issueTransaction.create({
      data: { code, memberId, bookId, status: IssueStatus.PENDING_APPROVAL },
    });
    await recordAudit({ actor, action: 'ISSUE_REQUEST', entityType: 'IssueTransaction', entityId: code, newValues: { bookId, memberId }, ipAddress: ip }, tx);
    return created;
  });
  return txn;
}

/** Eligibility summary for the librarian issue screen (§8.5 step 4, §8.6). */
export async function getEligibilityForTransaction(transactionId: number) {
  const txn = await prisma.issueTransaction.findUnique({ where: { id: transactionId } });
  if (!txn) throw new NotFoundError('Transaction not found');
  return runEligibilityChecks(txn.memberId, txn.bookId);
}

/** Approve path §8.5 step 6. Enforces all eligibility checks server-side (BR-05). */
export async function approveIssue(transactionId: number, dueDateOverride: Date | undefined, actor: AuthUser, ip?: string) {
  const txn = await prisma.issueTransaction.findUnique({ where: { id: transactionId }, include: { book: true } });
  if (!txn) throw new NotFoundError('Transaction not found');
  if (txn.status !== IssueStatus.PENDING_APPROVAL) throw new BusinessRuleError(`Cannot approve a transaction in status ${txn.status}`);

  const eligibility = await runEligibilityChecks(txn.memberId, txn.bookId);
  if (!eligibility.allPassed) {
    const failed = eligibility.checks.filter((c) => !c.passed).map((c) => c.message ?? c.label);
    throw new BusinessRuleError('Eligibility checks failed; cannot approve.', { failed });
  }

  const dueDate = dueDateOverride ?? eligibility.computedDueDate!;
  const member = await loadMemberWithContacts(txn.memberId);

  const updated = await prisma.$transaction(async (tx) => {
    // Decrement availability with a guard to avoid overselling under concurrency.
    const dec = await tx.book.updateMany({
      where: { id: txn.bookId, availableCopies: { gt: 0 } },
      data: { availableCopies: { decrement: 1 } },
    });
    if (dec.count === 0) throw new BusinessRuleError('No copies currently available. Offer reservation instead.');

    const u = await tx.issueTransaction.update({
      where: { id: transactionId },
      data: { status: IssueStatus.ISSUED, issueDate: new Date(), dueDate, issuedById: actor.id, fineStatus: FineStatus.NONE },
    });
    await fulfillReservation(tx, txn.memberId, txn.bookId);
    await recordAudit({ actor, action: 'ISSUE_APPROVE', entityType: 'IssueTransaction', entityId: txn.code, newValues: { dueDate, bookId: txn.bookId }, ipAddress: ip }, tx);
    return u;
  });

  await notify({
    type: 'ISSUE_CONFIRMED',
    channels: EMAIL_SMS,
    email: member.email, phone: member.phone, memberId: member.id,
    subject: `Book issued: ${txn.book.title}`,
    body: `"${txn.book.title}" (${txn.book.code}) has been issued to you. Due date: ${fmt(dueDate)}.`,
    relatedType: 'IssueTransaction', relatedId: txn.code,
  });
  return updated;
}

/** Reject sub-flow §8.7. Records reason + comments, no decrement, notifies member. */
export async function rejectIssue(transactionId: number, reason: string, comments: string | undefined, actor: AuthUser, ip?: string) {
  const txn = await prisma.issueTransaction.findUnique({ where: { id: transactionId }, include: { book: true } });
  if (!txn) throw new NotFoundError('Transaction not found');
  if (txn.status !== IssueStatus.PENDING_APPROVAL) throw new BusinessRuleError(`Cannot reject a transaction in status ${txn.status}`);

  const member = await loadMemberWithContacts(txn.memberId);

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.issueTransaction.update({
      where: { id: transactionId },
      data: { status: IssueStatus.REJECTED, rejectionReason: reason, rejectionComments: comments, rejectedById: actor.id, rejectedOn: new Date() },
    });
    await recordAudit({ actor, action: 'ISSUE_REJECT', entityType: 'IssueTransaction', entityId: txn.code, newValues: { reason, comments }, ipAddress: ip }, tx);
    return u;
  });

  await notify({
    type: 'ISSUE_REJECTED',
    channels: EMAIL_SMS,
    email: member.email, phone: member.phone, memberId: member.id,
    subject: `Issue request rejected: ${txn.book.title}`,
    body: `Your request to borrow "${txn.book.title}" (${txn.book.code}) was rejected.\nReason: ${reason}${comments ? `\nComments: ${comments}` : ''}\nYou may resolve the issue and resubmit your request.`,
    relatedType: 'IssueTransaction', relatedId: txn.code,
  });
  return updated;
}

/** Renewal sub-flow §8.8 (BR-03). */
export async function renewIssue(transactionId: number, actor: AuthUser, ip?: string) {
  const txn = await prisma.issueTransaction.findUnique({ where: { id: transactionId }, include: { book: true, member: { include: { membershipType: true } } } });
  if (!txn) throw new NotFoundError('Transaction not found');
  if (actor.role === Role.MEMBER && txn.memberId !== actor.memberId) throw new ForbiddenError();
  if (txn.status !== IssueStatus.ISSUED) throw new BusinessRuleError('Only an issued book can be renewed');

  const maxRenewals = txn.member.membershipType.maxRenewals;
  if (txn.renewalCount >= maxRenewals) throw new BusinessRuleError(`Renewal limit reached (max ${maxRenewals}).`);

  // no active reservation by another member (BR-03)
  const competing = await prisma.reservation.findFirst({
    where: { bookId: txn.bookId, status: { in: ['ACTIVE', 'AVAILABLE'] }, memberId: { not: txn.memberId } },
  });
  if (competing) throw new BusinessRuleError('Reserved by another member — cannot renew.');

  const loanDays = txn.member.membershipType.loanPeriodDays;
  const base = txn.dueDate && txn.dueDate > new Date() ? txn.dueDate : new Date();
  const newDue = new Date(base.getTime() + loanDays * 86400000);

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.issueTransaction.update({
      where: { id: transactionId },
      data: { dueDate: newDue, renewalCount: { increment: 1 } },
    });
    await recordAudit({ actor, action: 'ISSUE_RENEW', entityType: 'IssueTransaction', entityId: txn.code, oldValues: { dueDate: txn.dueDate }, newValues: { dueDate: newDue }, ipAddress: ip }, tx);
    return u;
  });

  await notify({
    type: 'RENEWAL_CONFIRMED',
    channels: EMAIL_SMS,
    email: txn.member.email, phone: txn.member.phone, memberId: txn.memberId,
    subject: `Renewal confirmed: ${txn.book.title}`,
    body: `"${txn.book.title}" renewed. New due date: ${fmt(newDue)}.`,
    relatedType: 'IssueTransaction', relatedId: txn.code,
  });
  return updated;
}

/** Return sub-flow §8.9 with fine/charge handling (BR-04, BR-06, A26). */
export async function returnBook(
  transactionId: number,
  input: { condition: ReturnCondition; paymentMode?: PaymentMode; receiptNumber?: string; waiveFine?: boolean },
  actor: AuthUser,
  ip?: string,
) {
  const txn = await prisma.issueTransaction.findUnique({ where: { id: transactionId }, include: { book: true, member: true } });
  if (!txn) throw new NotFoundError('Transaction not found');
  if (txn.status !== IssueStatus.ISSUED) throw new BusinessRuleError('Only an issued book can be returned');

  const returnDate = new Date();
  const { overdueDays, amount: overdueFine } = await calculateFine(txn.dueDate!, returnDate);
  let damageCharge = 0;
  let lostCharge = 0;
  if (input.condition === ReturnCondition.DAMAGED) damageCharge = await calculateDamageCharge();
  if (input.condition === ReturnCondition.LOST) lostCharge = await calculateLostCharge(txn.book.price);

  const totalCharge = overdueFine + damageCharge + lostCharge;
  const waived = !!input.waiveFine;
  const fineStatus: FineStatus = totalCharge === 0 ? FineStatus.NONE : waived ? FineStatus.WAIVED : FineStatus.PAID;
  const currency = await getString('currency', '₹');

  const updated = await prisma.$transaction(async (tx) => {
    // return copy to the shelf unless it's lost/unusable (A26)
    if (input.condition === ReturnCondition.LOST) {
      await tx.book.update({ where: { id: txn.bookId }, data: { numberOfCopies: { decrement: 1 } } });
    } else {
      await tx.book.update({ where: { id: txn.bookId }, data: { availableCopies: { increment: 1 } } });
    }

    const u = await tx.issueTransaction.update({
      where: { id: transactionId },
      data: {
        status: IssueStatus.RETURNED, returnDate, returnCondition: input.condition,
        fineAmount: overdueFine, damageCharge, lostCharge, fineStatus,
        paymentMode: totalCharge > 0 && !waived ? input.paymentMode : null,
        receiptNumber: totalCharge > 0 && !waived ? input.receiptNumber : null,
      },
    });

    if (totalCharge > 0 && !waived) {
      await tx.payment.create({
        data: { transactionId, amount: totalCharge, mode: input.paymentMode ?? PaymentMode.CASH, receiptNumber: input.receiptNumber, collectedById: actor.id },
      });
    }
    await recordAudit({
      actor, action: 'ISSUE_RETURN', entityType: 'IssueTransaction', entityId: txn.code,
      newValues: { condition: input.condition, overdueDays, overdueFine, damageCharge, lostCharge, fineStatus },
      ipAddress: ip,
    }, tx);
    return u;
  });

  // a returned copy may satisfy a waiting reservation
  await promoteReservationsForBook(txn.bookId);

  await notify({
    type: 'BOOK_RETURNED',
    channels: EMAIL_ONLY,
    email: txn.member.email, memberId: txn.memberId,
    subject: `Book returned: ${txn.book.title}`,
    body: `"${txn.book.title}" returned on ${fmt(returnDate)}.${totalCharge > 0 ? ` Charges: ${currency}${totalCharge} (${fineStatus}).` : ' No charges.'}`,
    relatedType: 'IssueTransaction', relatedId: txn.code,
  });

  return { transaction: updated, overdueDays, overdueFine, damageCharge, lostCharge, totalCharge, fineStatus };
}

export async function listTransactions(query: Record<string, unknown>, memberScope?: number) {
  const p = parsePagination(query);
  const where: Record<string, unknown> = {};
  if (memberScope) where.memberId = memberScope;
  else if (query.memberId) where.memberId = Number(query.memberId);
  if (query.bookId) where.bookId = Number(query.bookId);
  if (query.status) where.status = query.status;
  if (query.overdue === 'true') {
    where.status = IssueStatus.ISSUED;
    where.dueDate = { lt: new Date() };
  }
  const [rows, total] = await Promise.all([
    prisma.issueTransaction.findMany({
      where,
      include: { book: { select: { code: true, title: true, authors: true } }, member: { select: { code: true, fullName: true } } },
      orderBy: { createdAt: 'desc' }, skip: p.skip, take: p.take,
    }),
    prisma.issueTransaction.count({ where }),
  ]);
  return paginated(rows, total, p);
}

export async function getTransaction(id: number) {
  const txn = await prisma.issueTransaction.findUnique({
    where: { id },
    include: { book: true, member: true, payments: true },
  });
  if (!txn) throw new NotFoundError('Transaction not found');
  return txn;
}

/** Librarian dashboard counters (§8.7.2 step 6 rejection counter, overdue, pending). */
export async function dashboardStats() {
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const [pendingApprovals, issued, overdue, rejectedToday, returnedToday, issuedToday] = await Promise.all([
    prisma.issueTransaction.count({ where: { status: IssueStatus.PENDING_APPROVAL } }),
    prisma.issueTransaction.count({ where: { status: IssueStatus.ISSUED } }),
    prisma.issueTransaction.count({ where: { status: IssueStatus.ISSUED, dueDate: { lt: new Date() } } }),
    prisma.issueTransaction.count({ where: { status: IssueStatus.REJECTED, rejectedOn: { gte: startOfDay } } }),
    prisma.issueTransaction.count({ where: { status: IssueStatus.RETURNED, returnDate: { gte: startOfDay } } }),
    prisma.issueTransaction.count({ where: { status: IssueStatus.ISSUED, issueDate: { gte: startOfDay } } }),
  ]);
  return { pendingApprovals, issued, overdue, rejectedToday, returnedToday, issuedToday };
}
