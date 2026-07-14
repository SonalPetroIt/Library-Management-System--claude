import { addDays } from 'date-fns';
import { BookStatus, IssueStatus, MemberStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { getString } from '../config/config.service';

export interface EligibilityCheck {
  key: string;
  label: string;
  passed: boolean;
  message?: string;
}

export interface EligibilityResult {
  checks: EligibilityCheck[];
  allPassed: boolean;
  computedDueDate: Date | null;
}

function fmt(d: Date) {
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Runs all six eligibility checks from BRD §8.6 and returns a pass/fail summary
 * with librarian-facing messages. This is the single authority for whether an
 * issue may be approved — enforced server-side (BR-05).
 */
export async function runEligibilityChecks(memberId: number, bookId: number): Promise<EligibilityResult> {
  const currency = await getString('currency', '₹');
  const [member, book] = await Promise.all([
    prisma.member.findUnique({ where: { id: memberId }, include: { membershipType: true } }),
    prisma.book.findUnique({ where: { id: bookId } }),
  ]);

  const checks: EligibilityCheck[] = [];

  if (!member) {
    return { checks: [{ key: 'member', label: 'Member exists', passed: false, message: 'Member not found' }], allPassed: false, computedDueDate: null };
  }
  if (!book) {
    return { checks: [{ key: 'book', label: 'Book exists', passed: false, message: 'Book not found' }], allPassed: false, computedDueDate: null };
  }

  // 1. Membership active (BR-12)
  const membershipActive = member.status === MemberStatus.ACTIVE && member.endDate >= new Date();
  checks.push({
    key: 'membership',
    label: 'Membership is active',
    passed: membershipActive,
    message: membershipActive ? undefined : `Membership expired on ${fmt(member.endDate)}. Please renew before issuing.`,
  });

  // 2. Issued count < limit (BR-01)
  const issuedCount = await prisma.issueTransaction.count({ where: { memberId, status: IssueStatus.ISSUED } });
  const limit = member.membershipType.borrowLimit;
  checks.push({
    key: 'borrowLimit',
    label: 'Within borrowing limit',
    passed: issuedCount < limit,
    message: issuedCount < limit ? undefined : `Member already has ${issuedCount} books — limit is ${limit}.`,
  });

  // 3. Outstanding fines <= threshold (BR-05)
  const fineAgg = await prisma.issueTransaction.aggregate({
    where: { memberId, fineStatus: 'PENDING' },
    _sum: { fineAmount: true, damageCharge: true, lostCharge: true },
  });
  const outstanding = (fineAgg._sum.fineAmount ?? 0) + (fineAgg._sum.damageCharge ?? 0) + (fineAgg._sum.lostCharge ?? 0);
  const threshold = member.membershipType.fineThreshold;
  checks.push({
    key: 'fines',
    label: 'Outstanding fines within threshold',
    passed: outstanding <= threshold,
    message: outstanding <= threshold ? undefined : `Member has outstanding fine of ${currency}${outstanding} (threshold ${currency}${threshold}). Clear fine before issuing.`,
  });

  // 4. Book has available copies (>0)
  const available = book.availableCopies > 0;
  checks.push({
    key: 'availability',
    label: 'Copies available',
    passed: available,
    message: available ? undefined : 'No copies currently available. Offer reservation instead.',
  });

  // 5. Book not Archived/Lost/Damaged
  const issuable = book.status === BookStatus.ACTIVE;
  checks.push({
    key: 'bookStatus',
    label: 'Book is issuable',
    passed: issuable,
    message: issuable ? undefined : book.status === BookStatus.ARCHIVED
      ? 'Book is in Archive and cannot be issued. Please request a different copy.'
      : `Book is ${book.status} and cannot be issued.`,
  });

  // 6. No active reservation by another member with higher priority (front of queue)
  const frontReservation = await prisma.reservation.findFirst({
    where: { bookId, status: { in: ['ACTIVE', 'AVAILABLE'] } },
    orderBy: { queuePosition: 'asc' },
  });
  const reservedByOther = !!frontReservation && frontReservation.memberId !== memberId;
  checks.push({
    key: 'reservation',
    label: 'No competing reservation',
    passed: !reservedByOther,
    message: reservedByOther ? 'Reserved by another member. Cannot be issued to this member.' : undefined,
  });

  const allPassed = checks.every((c) => c.passed);
  const loanDays = member.membershipType.loanPeriodDays;
  const computedDueDate = allPassed ? addDays(new Date(), loanDays) : null;

  return { checks, allPassed, computedDueDate };
}
