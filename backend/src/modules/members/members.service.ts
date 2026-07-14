import { addYears } from 'date-fns';
import { IssueStatus, MemberStatus, MembershipTypeName, Role, FineStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { hashPassword } from '../../lib/password';
import { nextCode, CODE_PREFIX } from '../../lib/ids';
import { NotFoundError, ConflictError, BadRequestError } from '../../lib/errors';
import { AuthUser } from '../../types/express';
import { parsePagination, paginated } from '../../lib/pagination';
import { recordAudit } from '../audit/audit.service';
import { nanoid } from 'nanoid';

export async function listMembers(query: Record<string, unknown>) {
  const p = parsePagination(query);
  const where: Record<string, unknown> = {};
  if (query.status) where.status = query.status;
  if (query.q) {
    const q = String(query.q);
    where.OR = [
      { fullName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { code: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.member.findMany({ where, include: { membershipType: true }, orderBy: { createdAt: 'desc' }, skip: p.skip, take: p.take }),
    prisma.member.count({ where }),
  ]);
  return paginated(rows, total, p);
}

export async function getMember(id: number) {
  const member = await prisma.member.findUnique({ where: { id }, include: { membershipType: true } });
  if (!member) throw new NotFoundError('Member not found');
  return member;
}

export async function getMemberByCode(code: string) {
  const member = await prisma.member.findUnique({ where: { code }, include: { membershipType: true } });
  if (!member) throw new NotFoundError('Member not found');
  return member;
}

/**
 * Member summary shown on the librarian issue screen (§8.5 step 2):
 * profile, active membership, currently-issued count, outstanding fines.
 */
export async function getMemberSummary(id: number) {
  const member = await prisma.member.findUnique({ where: { id }, include: { membershipType: true } });
  if (!member) throw new NotFoundError('Member not found');

  const issuedCount = await prisma.issueTransaction.count({
    where: { memberId: id, status: IssueStatus.ISSUED },
  });

  const outstanding = await prisma.issueTransaction.aggregate({
    where: { memberId: id, fineStatus: FineStatus.PENDING },
    _sum: { fineAmount: true, damageCharge: true, lostCharge: true },
  });
  const outstandingFine =
    (outstanding._sum.fineAmount ?? 0) + (outstanding._sum.damageCharge ?? 0) + (outstanding._sum.lostCharge ?? 0);

  const activeReservations = await prisma.reservation.count({
    where: { memberId: id, status: { in: ['ACTIVE', 'AVAILABLE'] } },
  });

  const membershipActive = member.status === MemberStatus.ACTIVE && member.endDate >= new Date();

  return {
    member,
    membershipActive,
    issuedCount,
    borrowLimit: member.membershipType.borrowLimit,
    outstandingFine,
    fineThreshold: member.membershipType.fineThreshold,
    activeReservations,
  };
}

export async function createMember(input: {
  fullName: string; email: string; phone: string; address: string;
  membershipType: MembershipTypeName; startDate?: Date; endDate?: Date; password?: string;
}, actor: AuthUser, ip?: string) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new ConflictError('Email already in use');

  const membershipType = await prisma.membershipType.findUnique({ where: { name: input.membershipType } });
  if (!membershipType) throw new BadRequestError('Invalid membership type');

  const tempPassword = input.password ?? `Lib@${nanoid(8)}`;
  const passwordHash = await hashPassword(tempPassword);
  const start = input.startDate ?? new Date();
  const end = input.endDate ?? addYears(start, 1);

  const member = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email: input.email, passwordHash, fullName: input.fullName, role: Role.MEMBER },
    });
    const code = await nextCode(tx, CODE_PREFIX.MEMBER);
    const m = await tx.member.create({
      data: {
        code, userId: user.id, fullName: input.fullName, email: input.email, phone: input.phone,
        address: input.address, membershipTypeId: membershipType.id, startDate: start, endDate: end,
      },
      include: { membershipType: true },
    });
    await recordAudit({ actor, action: 'MEMBER_CREATE', entityType: 'Member', entityId: m.code, newValues: { email: m.email }, ipAddress: ip }, tx);
    return m;
  });

  // return temp password only when auto-generated (staff hands it to the member)
  return { member, temporaryPassword: input.password ? undefined : tempPassword };
}

export async function updateMember(id: number, data: Record<string, unknown>, actor: AuthUser, ip?: string) {
  const member = await prisma.member.findUnique({ where: { id } });
  if (!member) throw new NotFoundError('Member not found');

  const patch: Record<string, unknown> = { ...data };
  if (data.membershipType) {
    const mt = await prisma.membershipType.findUnique({ where: { name: data.membershipType as MembershipTypeName } });
    if (!mt) throw new BadRequestError('Invalid membership type');
    patch.membershipTypeId = mt.id;
    delete patch.membershipType;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.member.update({ where: { id }, data: patch, include: { membershipType: true } });
    await recordAudit({ actor, action: 'MEMBER_UPDATE', entityType: 'Member', entityId: member.code, oldValues: member, newValues: u, ipAddress: ip }, tx);
    return u;
  });
  return updated;
}

export async function setStatus(id: number, status: MemberStatus, reason: string | undefined, actor: AuthUser, ip?: string) {
  const member = await prisma.member.findUnique({ where: { id } });
  if (!member) throw new NotFoundError('Member not found');
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.member.update({ where: { id }, data: { status, suspendedReason: status === 'SUSPENDED' ? reason : null } });
    // keep the login in sync — suspended/expired members cannot authenticate for transactions
    await tx.user.update({ where: { id: member.userId }, data: { isActive: status === 'ACTIVE' } });
    await recordAudit({ actor, action: 'MEMBER_STATUS_CHANGE', entityType: 'Member', entityId: member.code, oldValues: { status: member.status }, newValues: { status, reason }, ipAddress: ip }, tx);
    return u;
  });
  return updated;
}
