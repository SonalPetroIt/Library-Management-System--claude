import { prisma } from '../../lib/prisma';
import { Tx } from '../../lib/prisma';
import { AuthUser } from '../../types/express';
import { parsePagination, paginated } from '../../lib/pagination';

export interface AuditInput {
  actor?: AuthUser | null; // null/undefined => SYSTEM
  action: string;
  entityType: string;
  entityId: string;
  oldValues?: unknown;
  newValues?: unknown;
  ipAddress?: string;
}

/**
 * Writes an audit-log entry (BR-11, NFR auditability). Accepts an optional
 * transaction client so it participates in the same DB transaction as the
 * mutation it records.
 */
export async function recordAudit(input: AuditInput, client: Tx | typeof prisma = prisma) {
  await client.auditLog.create({
    data: {
      userId: input.actor?.id ?? null,
      actorLabel: input.actor ? `${input.actor.role}:${input.actor.email}` : 'SYSTEM',
      action: input.action,
      entityType: input.entityType,
      entityId: String(input.entityId),
      oldValues: (input.oldValues as object) ?? undefined,
      newValues: (input.newValues as object) ?? undefined,
      ipAddress: input.ipAddress,
    },
  });
}

export async function listAudit(query: Record<string, unknown>) {
  const p = parsePagination(query);
  const where: Record<string, unknown> = {};
  if (query.entityType) where.entityType = query.entityType;
  if (query.entityId) where.entityId = String(query.entityId);
  if (query.action) where.action = query.action;

  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: p.skip,
      take: p.take,
      include: { user: { select: { email: true, fullName: true, role: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);
  return paginated(rows, total, p);
}
