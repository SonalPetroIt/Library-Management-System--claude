import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../modules/auth/jwt';
import { UnauthorizedError } from '../lib/errors';

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  if (req.cookies?.accessToken) return req.cookies.accessToken;
  return null;
}

/** Requires a valid access token; populates req.user. */
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) throw new UnauthorizedError('Authentication required');
  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      memberId: payload.memberId ?? null,
      fullName: payload.fullName,
    };
    next();
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }
}

/** Populates req.user if a token is present, but never rejects (for public catalogue). */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      memberId: payload.memberId ?? null,
      fullName: payload.fullName,
    };
  } catch {
    /* ignore — treat as guest */
  }
  next();
}
