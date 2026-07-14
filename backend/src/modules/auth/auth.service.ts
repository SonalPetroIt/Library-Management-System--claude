import { addDays, addYears } from 'date-fns';
import { nanoid } from 'nanoid';
import { Role } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { hashPassword, verifyPassword } from '../../lib/password';
import { nextCode, CODE_PREFIX } from '../../lib/ids';
import { UnauthorizedError, ConflictError, BadRequestError, NotFoundError } from '../../lib/errors';
import { AuthUser } from '../../types/express';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from './jwt';
import { RegisterInput } from './auth.schema';
import { recordAudit } from '../audit/audit.service';

function toAuthUser(u: {
  id: number;
  email: string;
  role: Role;
  fullName: string;
  member: { id: number } | null;
}): AuthUser {
  return { id: u.id, email: u.email, role: u.role, fullName: u.fullName, memberId: u.member?.id ?? null };
}

async function issueTokens(user: AuthUser) {
  const jti = nanoid();
  const refreshToken = signRefreshToken(user.id, jti);
  await prisma.refreshToken.create({
    data: { token: jti, userId: user.id, expiresAt: addDays(new Date(), 7) },
  });
  return { accessToken: signAccessToken(user), refreshToken };
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email }, include: { member: true } });
  if (!user || !user.isActive) throw new UnauthorizedError('Invalid credentials');
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) throw new UnauthorizedError('Invalid credentials');

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const authUser = toAuthUser(user);
  const tokens = await issueTokens(authUser);
  return { user: authUser, ...tokens };
}

export async function register(input: RegisterInput) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new ConflictError('An account with this email already exists');

  const membershipType = await prisma.membershipType.findUnique({ where: { name: input.membershipType } });
  if (!membershipType) throw new BadRequestError('Invalid membership type');

  const passwordHash = await hashPassword(input.password);

  const { user } = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: { email: input.email, passwordHash, fullName: input.fullName, role: Role.MEMBER },
    });
    const code = await nextCode(tx, CODE_PREFIX.MEMBER);
    const member = await tx.member.create({
      data: {
        code,
        userId: createdUser.id,
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        address: input.address,
        membershipTypeId: membershipType.id,
        startDate: new Date(),
        endDate: addYears(new Date(), 1), // 1-year default membership (A2)
      },
    });
    await recordAudit(
      { action: 'MEMBER_REGISTER', entityType: 'Member', entityId: member.code, newValues: { email: input.email } },
      tx,
    );
    return { user: { ...createdUser, member } };
  });

  const authUser = toAuthUser(user);
  const tokens = await issueTokens(authUser);
  return { user: authUser, ...tokens };
}

export async function refresh(refreshToken: string) {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new UnauthorizedError('Invalid refresh token');
  }
  const stored = await prisma.refreshToken.findUnique({ where: { token: payload.jti } });
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new UnauthorizedError('Refresh token expired or revoked');
  }
  const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: { member: true } });
  if (!user || !user.isActive) throw new UnauthorizedError('Account inactive');

  // rotate refresh token
  await prisma.refreshToken.update({ where: { token: payload.jti }, data: { revokedAt: new Date() } });
  const authUser = toAuthUser(user);
  const tokens = await issueTokens(authUser);
  return { user: authUser, ...tokens };
}

export async function logout(refreshToken?: string) {
  if (!refreshToken) return;
  try {
    const payload = verifyRefreshToken(refreshToken);
    await prisma.refreshToken.updateMany({
      where: { token: payload.jti, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  } catch {
    /* already invalid — nothing to revoke */
  }
}

export async function getMe(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { member: { include: { membershipType: true } } },
  });
  if (!user) throw new NotFoundError('User not found');
  const { passwordHash, ...safe } = user;
  return safe;
}

export async function changePassword(userId: number, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User not found');
  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) throw new BadRequestError('Current password is incorrect');
  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  // revoke all refresh tokens on password change
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}
