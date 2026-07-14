import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { AuthUser } from '../../types/express';

export interface AccessTokenPayload {
  sub: number;
  email: string;
  role: AuthUser['role'];
  memberId?: number | null;
  fullName: string;
}

export function signAccessToken(user: AuthUser): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    memberId: user.memberId ?? null,
    fullName: user.fullName,
  };
  return jwt.sign(payload, env.jwt.accessSecret, { expiresIn: env.jwt.accessTtl } as SignOptions);
}

export function signRefreshToken(userId: number, jti: string): string {
  return jwt.sign({ sub: userId, jti }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshTtl,
  } as SignOptions);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.jwt.accessSecret) as unknown as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): { sub: number; jti: string } {
  return jwt.verify(token, env.jwt.refreshSecret) as unknown as { sub: number; jti: string };
}
