import { startOfDay, endOfDay, startOfMonth, startOfYear } from 'date-fns';
import { IssueStatus, BookStatus, MemberStatus, RequestStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';

function range(query: Record<string, unknown>) {
  const from = query.from ? startOfDay(new Date(String(query.from))) : startOfDay(new Date());
  const to = query.to ? endOfDay(new Date(String(query.to))) : endOfDay(new Date());
  return { from, to };
}

/** 1. Daily issue / return / rejection report with rejection-reason breakdown. */
export async function issueReturnReject(query: Record<string, unknown>) {
  const { from, to } = range(query);
  const [issued, returned, rejected, rejectionBreakdown] = await Promise.all([
    prisma.issueTransaction.count({ where: { status: { in: [IssueStatus.ISSUED, IssueStatus.RETURNED] }, issueDate: { gte: from, lte: to } } }),
    prisma.issueTransaction.count({ where: { status: IssueStatus.RETURNED, returnDate: { gte: from, lte: to } } }),
    prisma.issueTransaction.count({ where: { status: IssueStatus.REJECTED, rejectedOn: { gte: from, lte: to } } }),
    prisma.issueTransaction.groupBy({ by: ['rejectionReason'], where: { status: IssueStatus.REJECTED, rejectedOn: { gte: from, lte: to } }, _count: true }),
  ]);
  return { from, to, issued, returned, rejected, rejectionBreakdown: rejectionBreakdown.map((r) => ({ reason: r.rejectionReason, count: r._count })) };
}

/** 2. Overdue books with member contact details. */
export async function overdueBooks() {
  const rows = await prisma.issueTransaction.findMany({
    where: { status: IssueStatus.ISSUED, dueDate: { lt: new Date() } },
    include: { book: { select: { code: true, title: true } }, member: { select: { code: true, fullName: true, email: true, phone: true } } },
    orderBy: { dueDate: 'asc' },
  });
  return rows.map((r) => ({
    transaction: r.code, book: r.book.code, title: r.book.title,
    member: r.member.code, memberName: r.member.fullName, email: r.member.email, phone: r.member.phone,
    dueDate: r.dueDate, daysOverdue: Math.max(0, Math.floor((Date.now() - r.dueDate!.getTime()) / 86400000)),
  }));
}

/** 3. Fine collection report (daily / monthly / yearly). */
export async function fineCollection(query: Record<string, unknown>) {
  const period = (query.period as string) ?? 'daily';
  const now = new Date();
  const from = period === 'yearly' ? startOfYear(now) : period === 'monthly' ? startOfMonth(now) : startOfDay(now);
  const agg = await prisma.payment.aggregate({ where: { createdAt: { gte: from } }, _sum: { amount: true }, _count: true });
  const byMode = await prisma.payment.groupBy({ by: ['mode'], where: { createdAt: { gte: from } }, _sum: { amount: true }, _count: true });
  return { period, from, totalCollected: agg._sum.amount ?? 0, paymentCount: agg._count, byMode };
}

/** 4. Most-issued books (top N by period). */
export async function mostIssued(query: Record<string, unknown>) {
  const topN = Math.min(100, Number(query.topN ?? 10));
  const { from, to } = range({ from: query.from ?? startOfYear(new Date()).toISOString(), to: query.to });
  const grouped = await prisma.issueTransaction.groupBy({
    by: ['bookId'],
    where: { issueDate: { gte: from, lte: to }, status: { in: [IssueStatus.ISSUED, IssueStatus.RETURNED] } },
    _count: true, orderBy: { _count: { bookId: 'desc' } }, take: topN,
  });
  const books = await prisma.book.findMany({ where: { id: { in: grouped.map((g) => g.bookId) } }, select: { id: true, code: true, title: true, authors: true } });
  const map = new Map(books.map((b) => [b.id, b]));
  return grouped.map((g) => ({ ...map.get(g.bookId), issues: g._count }));
}

/** 5. Member activity report (active / suspended / expired counts + lists). */
export async function memberActivity() {
  const byStatus = await prisma.member.groupBy({ by: ['status'], _count: true });
  const withActiveLoans = await prisma.issueTransaction.groupBy({ by: ['memberId'], where: { status: IssueStatus.ISSUED }, _count: true });
  return {
    byStatus: byStatus.map((s) => ({ status: s.status, count: s._count })),
    membersWithActiveLoans: withActiveLoans.length,
    totalMembers: await prisma.member.count(),
    activeMembers: await prisma.member.count({ where: { status: MemberStatus.ACTIVE } }),
  };
}

/** 6. New acquisitions report (books added within range). */
export async function newAcquisitions(query: Record<string, unknown>) {
  const { from, to } = range({ from: query.from ?? startOfMonth(new Date()).toISOString(), to: query.to });
  const rows = await prisma.book.findMany({
    where: { addedOn: { gte: from, lte: to } },
    select: { code: true, title: true, authors: true, category: true, numberOfCopies: true, addedOn: true, acquisitionDate: true },
    orderBy: { addedOn: 'desc' },
  });
  return { from, to, count: rows.length, rows };
}

/** 7. Book Requests report — by status, category, requester. */
export async function bookRequestsReport() {
  const [byStatus, byCategory] = await Promise.all([
    prisma.bookRequest.groupBy({ by: ['status'], _count: true }),
    prisma.bookRequest.groupBy({ by: ['category'], _count: true }),
  ]);
  return {
    byStatus: byStatus.map((s) => ({ status: s.status, count: s._count })),
    byCategory: byCategory.map((c) => ({ category: c.category, count: c._count })),
    total: await prisma.bookRequest.count(),
  };
}

/** 8. Top requested titles (for procurement planning) — by upvotes/frequency. */
export async function topRequested(query: Record<string, unknown>) {
  const topN = Math.min(100, Number(query.topN ?? 10));
  const requests = await prisma.bookRequest.findMany({
    where: { status: { in: [RequestStatus.SUBMITTED, RequestStatus.UNDER_REVIEW, RequestStatus.ADMIN_REVIEW, RequestStatus.APPROVED] } },
    include: { _count: { select: { votes: true } } },
  });
  return requests
    .map((r) => ({ code: r.code, title: r.title, authors: r.authors, category: r.category, priority: r.priority, votes: r._count.votes }))
    .sort((a, b) => b.votes - a.votes)
    .slice(0, topN);
}

/** 9. Daily archive report — books archived / flagged in range. */
export async function archiveReport(query: Record<string, unknown>) {
  const { from, to } = range(query);
  const archived = await prisma.book.findMany({
    where: { status: BookStatus.ARCHIVED, archiveDate: { gte: from, lte: to } },
    select: { code: true, title: true, archiveDate: true, archiveReason: true, archivedBy: true },
    orderBy: { archiveDate: 'desc' },
  });
  return { from, to, archivedCount: archived.length, archived };
}

/** 10. Inventory / stock report by category, shelf, or status. */
export async function inventory(query: Record<string, unknown>) {
  const groupBy = (query.groupBy as string) ?? 'category';
  if (groupBy === 'status') {
    const byStatus = await prisma.book.groupBy({ by: ['status'], _sum: { numberOfCopies: true, availableCopies: true }, _count: true });
    return { groupBy, rows: byStatus };
  }
  if (groupBy === 'shelf') {
    const byShelf = await prisma.book.groupBy({ by: ['shelfLocation'], _sum: { numberOfCopies: true, availableCopies: true }, _count: true });
    return { groupBy, rows: byShelf };
  }
  const byCategory = await prisma.book.groupBy({ by: ['category'], _sum: { numberOfCopies: true, availableCopies: true }, _count: true });
  return { groupBy, rows: byCategory };
}
