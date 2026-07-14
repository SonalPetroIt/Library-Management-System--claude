import { RequestStatus, RequestPriority, Role, BookStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { nextCode, CODE_PREFIX } from '../../lib/ids';
import { NotFoundError, BusinessRuleError, ForbiddenError, ConflictError } from '../../lib/errors';
import { AuthUser } from '../../types/express';
import { parsePagination, paginated } from '../../lib/pagination';
import { getNumber } from '../config/config.service';
import { recordAudit } from '../audit/audit.service';
import { notify, EMAIL_ONLY } from '../notifications/notifications.service';
import * as booksService from '../books/books.service';
import { CreateBookInput } from '../books/books.schema';

const OPEN_STATUSES: RequestStatus[] = [RequestStatus.SUBMITTED, RequestStatus.UNDER_REVIEW, RequestStatus.ADMIN_REVIEW, RequestStatus.APPROVED];

function normalize(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function memberContacts(memberId: number) {
  const m = await prisma.member.findUnique({ where: { id: memberId } });
  if (!m) throw new NotFoundError('Member not found');
  return m;
}

/**
 * §9.5 — create a new-title request. Enforces the open-request limit (BR-14),
 * detects existing catalogue matches (→ reserve) and duplicate open requests
 * (→ upvote), unless the caller passes force=true (BR-16, §9.11 E1).
 */
export async function createRequest(
  memberId: number,
  input: { title: string; authors: string; isbn?: string; publisherEdition?: string; category: string; reason: string; priority: RequestPriority; force?: boolean },
  actor: AuthUser,
  ip?: string,
) {
  const maxOpen = await getNumber('maxOpenRequests', 5);
  const openCount = await prisma.bookRequest.count({ where: { memberId, status: { in: OPEN_STATUSES } } });
  if (openCount >= maxOpen) {
    throw new BusinessRuleError(`You have reached the maximum of ${maxOpen} open requests. Please wait for existing requests to be processed.`);
  }

  const nTitle = normalize(input.title);

  // (a) already in catalogue → suggest reserve (§9.5 step 4)
  if (!input.force) {
    const catalogueMatch = await prisma.book.findFirst({
      where: { status: BookStatus.ACTIVE, OR: [input.isbn ? { isbn: input.isbn.replace(/[\s-]/g, '') } : {}, { title: { equals: input.title, mode: 'insensitive' } }] },
    });
    if (catalogueMatch) {
      return { duplicate: 'CATALOGUE' as const, book: catalogueMatch, message: 'This title is already in the catalogue. You can reserve it instead.' };
    }

    // (b) existing open request → suggest upvote (BR-16)
    const openRequests = await prisma.bookRequest.findMany({ where: { status: { in: OPEN_STATUSES } }, select: { id: true, code: true, title: true, _count: { select: { votes: true } } } });
    const match = openRequests.find((r) => normalize(r.title) === nTitle);
    if (match) {
      return { duplicate: 'REQUEST' as const, request: match, message: 'A request for this title already exists. Upvote it instead of creating a duplicate.' };
    }
  }

  const request = await prisma.$transaction(async (tx) => {
    const code = await nextCode(tx, CODE_PREFIX.REQUEST);
    const r = await tx.bookRequest.create({
      data: {
        code, memberId, title: input.title, authors: input.authors, isbn: input.isbn,
        publisherEdition: input.publisherEdition, category: input.category, reason: input.reason,
        priority: input.priority, status: RequestStatus.SUBMITTED,
      },
    });
    await recordAudit({ actor, action: 'REQUEST_SUBMIT', entityType: 'BookRequest', entityId: code, newValues: { title: input.title }, ipAddress: ip }, tx);
    return r;
  });

  const member = await memberContacts(memberId);
  const turnaround = await getNumber('reviewTurnaroundDays', 5);
  await notify({
    type: 'REQUEST_SUBMITTED', channels: EMAIL_ONLY, email: member.email, memberId,
    subject: `Book request received: ${request.code}`,
    body: `We received your request for "${input.title}". Reference ${request.code}. Expected review turnaround: ${turnaround} business days.`,
    relatedType: 'BookRequest', relatedId: request.code,
  });

  return { duplicate: null, request };
}

export async function voteRequest(requestId: number, memberId: number, actor: AuthUser) {
  const request = await prisma.bookRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new NotFoundError('Request not found');
  if (!OPEN_STATUSES.includes(request.status)) throw new BusinessRuleError('This request is no longer open for votes');
  try {
    await prisma.bookRequestVote.create({ data: { requestId, memberId } });
  } catch {
    throw new ConflictError('You have already upvoted this request');
  }
  await recordAudit({ actor, action: 'REQUEST_UPVOTE', entityType: 'BookRequest', entityId: request.code });
  const votes = await prisma.bookRequestVote.count({ where: { requestId } });
  return { requestId, votes };
}

export async function listRequests(query: Record<string, unknown>, memberScope?: number) {
  const p = parsePagination(query);
  const where: Record<string, unknown> = {};
  if (memberScope) where.memberId = memberScope;
  else if (query.memberId) where.memberId = Number(query.memberId);
  if (query.status) where.status = query.status;
  if (query.category) where.category = query.category;

  const [rows, total] = await Promise.all([
    prisma.bookRequest.findMany({
      where, include: { member: { select: { code: true, fullName: true } }, _count: { select: { votes: true } } },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }], skip: p.skip, take: p.take,
    }),
    prisma.bookRequest.count({ where }),
  ]);
  return paginated(rows, total, p);
}

export async function getRequest(id: number) {
  const r = await prisma.bookRequest.findUnique({
    where: { id },
    include: { member: { select: { code: true, fullName: true, email: true } }, _count: { select: { votes: true } } },
  });
  if (!r) throw new NotFoundError('Request not found');
  return r;
}

export async function startReview(id: number, actor: AuthUser, ip?: string) {
  const r = await prisma.bookRequest.findUnique({ where: { id } });
  if (!r) throw new NotFoundError('Request not found');
  if (r.status !== RequestStatus.SUBMITTED) throw new BusinessRuleError('Only submitted requests can move to review');
  const updated = await prisma.bookRequest.update({ where: { id }, data: { status: RequestStatus.UNDER_REVIEW, reviewedById: actor.id, reviewedAt: new Date() } });
  await recordAudit({ actor, action: 'REQUEST_REVIEW_START', entityType: 'BookRequest', entityId: r.code, ipAddress: ip });
  await notifyStatus(r.memberId, r.code, r.title, 'Under Review');
  return updated;
}

/** §9.7 approve; escalates to Admin if cost exceeds threshold (BR-15, §9.9). */
export async function approveRequest(id: number, estimatedCost: number, comments: string | undefined, actor: AuthUser, ip?: string) {
  const r = await prisma.bookRequest.findUnique({ where: { id } });
  if (!r) throw new NotFoundError('Request not found');
  if (!([RequestStatus.UNDER_REVIEW, RequestStatus.SUBMITTED] as RequestStatus[]).includes(r.status)) {
    throw new BusinessRuleError('Only a submitted/under-review request can be approved');
  }
  const threshold = await getNumber('requestCostThreshold', 2000);
  const escalate = estimatedCost > threshold;

  const updated = await prisma.bookRequest.update({
    where: { id },
    data: {
      estimatedCost, reviewerComments: comments,
      status: escalate ? RequestStatus.ADMIN_REVIEW : RequestStatus.APPROVED,
      reviewedById: actor.id, reviewedAt: new Date(),
      approvedById: escalate ? null : actor.id, approvedOn: escalate ? null : new Date(),
    },
  });
  await recordAudit({ actor, action: escalate ? 'REQUEST_ESCALATE' : 'REQUEST_APPROVE', entityType: 'BookRequest', entityId: r.code, newValues: { estimatedCost, escalate }, ipAddress: ip });

  const member = await memberContacts(r.memberId);
  if (escalate) {
    // notify admins of escalation (§12 admin escalation)
    await notify({
      type: 'REQUEST_ADMIN_ESCALATION', channels: EMAIL_ONLY,
      email: undefined, subject: `High-value request needs approval: ${r.code}`,
      body: `Request ${r.code} "${r.title}" estimated at cost ${estimatedCost} exceeds the ${threshold} threshold and needs Admin approval. Librarian notes: ${comments ?? '—'}`,
      relatedType: 'BookRequest', relatedId: r.code,
    });
    await notifyStatus(r.memberId, r.code, r.title, 'Escalated for Admin approval', member.email);
  } else {
    await notifyStatus(r.memberId, r.code, r.title, 'Approved — book will be procured', member.email);
  }
  return { request: updated, escalated: escalate, prSummary: escalate ? null : buildPrSummary(updated) };
}

/** §9.9 admin decision on an escalated request. */
export async function adminDecision(id: number, decision: 'APPROVE' | 'REJECT' | 'SEND_BACK', comments: string | undefined, reason: string | undefined, actor: AuthUser, ip?: string) {
  const r = await prisma.bookRequest.findUnique({ where: { id } });
  if (!r) throw new NotFoundError('Request not found');
  if (r.status !== RequestStatus.ADMIN_REVIEW) throw new BusinessRuleError('Request is not awaiting admin review');

  let data: Record<string, unknown>;
  let action: string;
  let statusLabel: string;
  if (decision === 'APPROVE') {
    data = { status: RequestStatus.APPROVED, approvedById: actor.id, approvedOn: new Date() };
    action = 'REQUEST_ADMIN_APPROVE'; statusLabel = 'Approved — book will be procured';
  } else if (decision === 'REJECT') {
    data = { status: RequestStatus.REJECTED, rejectionReason: reason ?? 'Rejected by Admin', rejectionComments: comments, rejectedById: actor.id, rejectedOn: new Date() };
    action = 'REQUEST_ADMIN_REJECT'; statusLabel = 'Rejected';
  } else {
    data = { status: RequestStatus.UNDER_REVIEW, reviewerComments: comments }; // send back to librarian
    action = 'REQUEST_ADMIN_SENDBACK'; statusLabel = 'Sent back for more information';
  }
  const updated = await prisma.bookRequest.update({ where: { id }, data });
  await recordAudit({ actor, action, entityType: 'BookRequest', entityId: r.code, newValues: { decision, comments }, ipAddress: ip });
  await notifyStatus(r.memberId, r.code, r.title, statusLabel);
  return { request: updated, prSummary: decision === 'APPROVE' ? buildPrSummary(updated) : null };
}

/** §9.8 reject. */
export async function rejectRequest(id: number, reason: string, comments: string, actor: AuthUser, ip?: string) {
  const r = await prisma.bookRequest.findUnique({ where: { id } });
  if (!r) throw new NotFoundError('Request not found');
  if (!([RequestStatus.SUBMITTED, RequestStatus.UNDER_REVIEW, RequestStatus.ADMIN_REVIEW] as RequestStatus[]).includes(r.status)) {
    throw new BusinessRuleError('This request cannot be rejected in its current status');
  }
  const updated = await prisma.bookRequest.update({
    where: { id },
    data: { status: RequestStatus.REJECTED, rejectionReason: reason, rejectionComments: comments, rejectedById: actor.id, rejectedOn: new Date() },
  });
  await recordAudit({ actor, action: 'REQUEST_REJECT', entityType: 'BookRequest', entityId: r.code, newValues: { reason, comments }, ipAddress: ip });
  const member = await memberContacts(r.memberId);
  await notify({
    type: 'REQUEST_REJECTED', channels: EMAIL_ONLY, email: member.email, memberId: r.memberId,
    subject: `Request ${r.code} was not approved`,
    body: `Your request for "${r.title}" was rejected.\nReason: ${reason}\nComments: ${comments}`,
    relatedType: 'BookRequest', relatedId: r.code,
  });
  return updated;
}

/** §9.10 cancel by owning member before Procured. */
export async function cancelRequest(id: number, actor: AuthUser, ip?: string) {
  const r = await prisma.bookRequest.findUnique({ where: { id } });
  if (!r) throw new NotFoundError('Request not found');
  if (actor.role === Role.MEMBER && r.memberId !== actor.memberId) throw new ForbiddenError();
  if (r.status === RequestStatus.PROCURED || r.status === RequestStatus.CANCELLED) {
    throw new BusinessRuleError('Request can no longer be cancelled');
  }
  const updated = await prisma.bookRequest.update({ where: { id }, data: { status: RequestStatus.CANCELLED } });
  await recordAudit({ actor, action: 'REQUEST_CANCEL', entityType: 'BookRequest', entityId: r.code, ipAddress: ip });
  return updated;
}

/** §9.7 step 7-8 — mark procured & add to catalogue via the Add Book workflow. */
export async function markProcured(id: number, bookInput: CreateBookInput, actor: AuthUser, ip?: string) {
  const r = await prisma.bookRequest.findUnique({ where: { id } });
  if (!r) throw new NotFoundError('Request not found');
  if (r.status !== RequestStatus.APPROVED) throw new BusinessRuleError('Only an approved request can be marked as procured');

  const book = await booksService.createBook(bookInput, actor, ip);
  const updated = await prisma.bookRequest.update({ where: { id }, data: { status: RequestStatus.PROCURED, procuredBookId: book.id } });
  await recordAudit({ actor, action: 'REQUEST_PROCURED', entityType: 'BookRequest', entityId: r.code, newValues: { bookCode: book.code }, ipAddress: ip });

  const member = await memberContacts(r.memberId);
  await notify({
    type: 'REQUEST_PROCURED', channels: EMAIL_ONLY, email: member.email, memberId: r.memberId,
    subject: `Requested book now available: ${book.title}`,
    body: `Great news! "${book.title}" (${book.code}) — which you requested (${r.code}) — is now in the catalogue and available to borrow or reserve.`,
    relatedType: 'BookRequest', relatedId: r.code,
  });
  return { request: updated, book };
}

/** §9.7 step 4 — Procurement Request summary that can be exported/emailed. */
export function buildPrSummary(r: { code: string; title: string; authors: string; isbn: string | null; publisherEdition: string | null; category: string; estimatedCost: number | null; priority: string }) {
  return {
    procurementRequest: r.code,
    title: r.title,
    authors: r.authors,
    isbn: r.isbn ?? 'N/A',
    publisherEdition: r.publisherEdition ?? 'N/A',
    category: r.category,
    estimatedCost: r.estimatedCost ?? 'TBD',
    priority: r.priority,
    generatedAt: new Date().toISOString(),
  };
}

async function notifyStatus(memberId: number, code: string, title: string, statusLabel: string, email?: string) {
  const to = email ?? (await memberContacts(memberId)).email;
  await notify({
    type: 'REQUEST_STATUS_CHANGE', channels: EMAIL_ONLY, email: to, memberId,
    subject: `Request ${code} status update`,
    body: `Your request for "${title}" is now: ${statusLabel}.`,
    relatedType: 'BookRequest', relatedId: code,
  });
}
