import { BookStatus, Prisma, Role } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import { prisma } from '../../lib/prisma';
import { nextCode, CODE_PREFIX } from '../../lib/ids';
import { NotFoundError, ConflictError, BusinessRuleError, BadRequestError } from '../../lib/errors';
import { AuthUser } from '../../types/express';
import { parsePagination, paginated } from '../../lib/pagination';
import { getBool } from '../config/config.service';
import { recordAudit } from '../audit/audit.service';
import { notify, EMAIL_ONLY } from '../notifications/notifications.service';
import { CreateBookInput } from './books.schema';

const MEMBER_VISIBLE_STATUSES: BookStatus[] = [BookStatus.ACTIVE];

/** Catalogue search (BRD §4.1, §6). Guests/members see only ACTIVE non-archived books. */
export async function searchBooks(query: Record<string, unknown>, user?: AuthUser) {
  const p = parsePagination(query);
  const isStaff = user && (user.role === Role.ADMIN || user.role === Role.LIBRARIAN);

  const where: Prisma.BookWhereInput = {};
  const and: Prisma.BookWhereInput[] = [];

  if (query.q) {
    const q = String(query.q);
    and.push({
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { authors: { contains: q, mode: 'insensitive' } },
        { isbn: { contains: q.replace(/[\s-]/g, '') } },
        { publisher: { contains: q, mode: 'insensitive' } },
        { code: { contains: q, mode: 'insensitive' } },
      ],
    });
  }
  if (query.category) where.category = String(query.category);
  if (query.language) where.language = String(query.language);
  if (query.availableOnly) where.availableCopies = { gt: 0 };

  if (isStaff) {
    if (query.status) where.status = String(query.status) as BookStatus;
    else if (!query.includeArchived) where.status = { not: BookStatus.ARCHIVED };
  } else {
    // members/guests: only ACTIVE, never archived/pending/rejected (BR-09, A6, A24)
    where.status = { in: MEMBER_VISIBLE_STATUSES };
  }

  const sortField = (query.sort as string) ?? 'title';
  const orderBy: Prisma.BookOrderByWithRelationInput =
    sortField === 'acquisitionDate'
      ? { acquisitionDate: 'desc' }
      : sortField === 'publicationYear'
        ? { publicationYear: 'desc' }
        : { title: 'asc' };

  const finalWhere: Prisma.BookWhereInput = and.length ? { AND: [where, ...and] } : where;

  const [rows, total] = await Promise.all([
    prisma.book.findMany({ where: finalWhere, orderBy, skip: p.skip, take: p.take }),
    prisma.book.count({ where: finalWhere }),
  ]);
  return paginated(rows, total, p);
}

export async function getBook(id: number, user?: AuthUser) {
  const book = await prisma.book.findUnique({ where: { id } });
  if (!book) throw new NotFoundError('Book not found');
  const isStaff = user && (user.role === Role.ADMIN || user.role === Role.LIBRARIAN);
  if (!isStaff && book.status !== BookStatus.ACTIVE) throw new NotFoundError('Book not found');
  return book;
}

/** ISBN lookup for the Add Book form (§7.5 step 2/3). */
export async function lookupByIsbn(isbn: string) {
  const book = await prisma.book.findFirst({ where: { isbn } });
  return book; // null => not found, blank form
}

/** Create a new book (§7.5). Handles approval flag (A3/A24) and auto fields. */
export async function createBook(input: CreateBookInput, user: AuthUser, ip?: string) {
  const existing = await prisma.book.findFirst({ where: { isbn: input.isbn } });
  if (existing) {
    throw new ConflictError(
      `A book with ISBN ${input.isbn} already exists (${existing.code}). Use "Add Copies" instead.`,
    );
  }

  const approvalRequired = await getBool('bookAddApprovalRequired', false);

  const book = await prisma.$transaction(async (tx) => {
    const code = await nextCode(tx, CODE_PREFIX.BOOK);
    const created = await tx.book.create({
      data: {
        code,
        isbn: input.isbn,
        title: input.title,
        authors: input.authors,
        publisher: input.publisher,
        publicationYear: input.publicationYear,
        edition: input.edition,
        category: input.category,
        language: input.language,
        numberOfCopies: input.numberOfCopies,
        availableCopies: approvalRequired ? 0 : input.numberOfCopies, // Available = Copies once active
        shelfLocation: input.shelfLocation,
        acquisitionDate: input.acquisitionDate,
        price: input.price,
        description: input.description,
        status: approvalRequired ? BookStatus.PENDING_APPROVAL : BookStatus.ACTIVE,
        approvalRequired,
        addedById: user.id,
      },
    });
    await recordAudit(
      { actor: user, action: 'BOOK_ADD', entityType: 'Book', entityId: created.code, newValues: created, ipAddress: ip },
      tx,
    );
    return created;
  });

  if (approvalRequired) {
    await notify({
      type: 'BOOK_PENDING_APPROVAL',
      channels: EMAIL_ONLY,
      email: undefined, // routed to admins in a fuller impl; logged for now
      subject: `Book pending approval: ${book.title}`,
      body: `Book ${book.code} (${book.title}) was added by ${user.email} and awaits approval.`,
      relatedType: 'Book',
      relatedId: book.code,
    });
  }
  return book;
}

/** A1 — add copies to an existing title by ISBN; metadata is locked. */
export async function addCopies(id: number, additionalCopies: number, shelfLocation: string | undefined, user: AuthUser, ip?: string) {
  const book = await prisma.book.findUnique({ where: { id } });
  if (!book) throw new NotFoundError('Book not found');
  if (book.status === BookStatus.ARCHIVED) throw new BusinessRuleError('Cannot add copies to an archived book. Restore it first.');

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.book.update({
      where: { id },
      data: {
        numberOfCopies: { increment: additionalCopies },
        availableCopies: { increment: additionalCopies },
        shelfLocation: shelfLocation ?? book.shelfLocation,
      },
    });
    await recordAudit(
      {
        actor: user,
        action: 'BOOK_ADD_COPIES',
        entityType: 'Book',
        entityId: book.code,
        oldValues: { numberOfCopies: book.numberOfCopies, availableCopies: book.availableCopies },
        newValues: { numberOfCopies: u.numberOfCopies, availableCopies: u.availableCopies },
        ipAddress: ip,
      },
      tx,
    );
    return u;
  });
  return updated;
}

export async function updateBook(id: number, data: Record<string, unknown>, user: AuthUser, ip?: string) {
  const book = await prisma.book.findUnique({ where: { id } });
  if (!book) throw new NotFoundError('Book not found');
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.book.update({ where: { id }, data });
    await recordAudit(
      { actor: user, action: 'BOOK_UPDATE', entityType: 'Book', entityId: book.code, oldValues: book, newValues: u, ipAddress: ip },
      tx,
    );
    return u;
  });
  return updated;
}

// ─── Approval flow (A3) ──────────────────────────────────────────────────────

export async function approveBook(id: number, user: AuthUser, ip?: string) {
  const book = await prisma.book.findUnique({ where: { id } });
  if (!book) throw new NotFoundError('Book not found');
  if (book.status !== BookStatus.PENDING_APPROVAL) throw new BusinessRuleError('Book is not pending approval');
  return prisma.$transaction(async (tx) => {
    const u = await tx.book.update({
      where: { id },
      data: { status: BookStatus.ACTIVE, availableCopies: book.numberOfCopies },
    });
    await recordAudit({ actor: user, action: 'BOOK_APPROVE', entityType: 'Book', entityId: book.code, ipAddress: ip }, tx);
    return u;
  });
}

export async function rejectBook(id: number, comments: string, user: AuthUser, ip?: string) {
  const book = await prisma.book.findUnique({ where: { id } });
  if (!book) throw new NotFoundError('Book not found');
  if (book.status !== BookStatus.PENDING_APPROVAL) throw new BusinessRuleError('Book is not pending approval');
  return prisma.$transaction(async (tx) => {
    const u = await tx.book.update({
      where: { id },
      data: { status: BookStatus.REJECTED, archiveNotes: comments },
    });
    await recordAudit(
      { actor: user, action: 'BOOK_REJECT', entityType: 'Book', entityId: book.code, newValues: { comments }, ipAddress: ip },
      tx,
    );
    return u;
  });
}

// ─── A2 Bulk upload ──────────────────────────────────────────────────────────

export interface BulkRowError {
  row: number;
  data: Record<string, string>;
  errors: string[];
}

export const BULK_TEMPLATE_HEADERS = [
  'isbn', 'title', 'authors', 'publisher', 'publicationYear', 'edition',
  'category', 'language', 'numberOfCopies', 'shelfLocation', 'acquisitionDate', 'price', 'description',
];

/** Parse & import a CSV of books (A2). Returns per-row success/failure summary. */
export async function bulkUpload(csv: string, user: AuthUser, ip?: string) {
  let records: Record<string, string>[];
  try {
    records = parse(csv, { columns: true, skip_empty_lines: true, trim: true });
  } catch (e) {
    throw new BadRequestError('Could not parse CSV: ' + (e as Error).message);
  }
  if (records.length === 0) throw new BadRequestError('CSV contains no data rows');
  if (records.length > 5000) throw new BadRequestError('Bulk upload is limited to 5000 rows per file');

  const { createBookSchema } = await import('./books.schema');
  const succeeded: string[] = [];
  const failed: BulkRowError[] = [];

  for (let i = 0; i < records.length; i++) {
    const raw = records[i];
    const parsedInput = {
      isbn: raw.isbn,
      title: raw.title,
      authors: raw.authors,
      publisher: raw.publisher,
      publicationYear: raw.publicationYear ? Number(raw.publicationYear) : undefined,
      edition: raw.edition || undefined,
      category: raw.category,
      language: raw.language,
      numberOfCopies: raw.numberOfCopies ? Number(raw.numberOfCopies) : undefined,
      shelfLocation: raw.shelfLocation,
      acquisitionDate: raw.acquisitionDate,
      price: raw.price ? Number(raw.price) : undefined,
      description: raw.description || undefined,
    };
    const result = createBookSchema.safeParse(parsedInput);
    if (!result.success) {
      failed.push({ row: i + 2, data: raw, errors: result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`) });
      continue;
    }
    try {
      const created = await createBook(result.data, user, ip);
      succeeded.push(created.code);
    } catch (e) {
      failed.push({ row: i + 2, data: raw, errors: [(e as Error).message] });
    }
  }

  await recordAudit(
    {
      actor: user,
      action: 'BOOK_BULK_UPLOAD',
      entityType: 'Book',
      entityId: 'bulk',
      newValues: { total: records.length, succeeded: succeeded.length, failed: failed.length },
      ipAddress: ip,
    },
  );

  return { total: records.length, succeededCount: succeeded.length, failedCount: failed.length, succeeded, failed };
}
