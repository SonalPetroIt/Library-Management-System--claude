import { Role } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { hashPassword } from '../../lib/password';
import { NotFoundError, ConflictError, BadRequestError } from '../../lib/errors';
import { AuthUser } from '../../types/express';
import { parsePagination, paginated } from '../../lib/pagination';
import { recordAudit } from '../audit/audit.service';

const safeSelect = { id: true, email: true, fullName: true, role: true, isActive: true, lastLoginAt: true, createdAt: true };

export async function listUsers(query: Record<string, unknown>) {
  const p = parsePagination(query);
  const where: Record<string, unknown> = {};
  if (query.role) where.role = query.role;
  if (query.q) {
    const q = String(query.q);
    where.OR = [{ email: { contains: q, mode: 'insensitive' } }, { fullName: { contains: q, mode: 'insensitive' } }];
  }
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, select: safeSelect, orderBy: { createdAt: 'desc' }, skip: p.skip, take: p.take }),
    prisma.user.count({ where }),
  ]);
  return paginated(rows, total, p);
}

/** Create staff (Admin/Librarian) accounts. Members are created via /members or /auth/register. */
export async function createStaff(input: { email: string; fullName: string; password: string; role: 'ADMIN' | 'LIBRARIAN' }, actor: AuthUser, ip?: string) {
  if (input.role === 'ADMIN' || input.role === 'LIBRARIAN') {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw new ConflictError('Email already in use');
    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: { email: input.email, fullName: input.fullName, passwordHash, role: input.role as Role },
      select: safeSelect,
    });
    await recordAudit({ actor, action: 'USER_CREATE', entityType: 'User', entityId: user.email, newValues: { role: user.role }, ipAddress: ip });
    return user;
  }
  throw new BadRequestError('Only ADMIN or LIBRARIAN can be created here');
}

export async function updateRole(id: number, role: Role, actor: AuthUser, ip?: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new NotFoundError('User not found');
  if (user.role === Role.MEMBER || role === Role.MEMBER) {
    throw new BadRequestError('Member role is managed through the Members module');
  }
  const updated = await prisma.user.update({ where: { id }, data: { role }, select: safeSelect });
  await recordAudit({ actor, action: 'USER_ROLE_CHANGE', entityType: 'User', entityId: user.email, oldValues: { role: user.role }, newValues: { role }, ipAddress: ip });
  return updated;
}

export async function setActive(id: number, isActive: boolean, actor: AuthUser, ip?: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new NotFoundError('User not found');
  if (user.id === actor.id) throw new BadRequestError('You cannot deactivate your own account');
  const updated = await prisma.user.update({ where: { id }, data: { isActive }, select: safeSelect });
  await recordAudit({ actor, action: isActive ? 'USER_ACTIVATE' : 'USER_DEACTIVATE', entityType: 'User', entityId: user.email, ipAddress: ip });
  return updated;
}
