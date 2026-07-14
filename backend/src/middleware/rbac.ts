import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../lib/errors';

/** Restricts a route to one or more roles (BRD §5). */
export function authorize(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    if (!roles.includes(req.user.role)) {
      throw new ForbiddenError(`Requires role: ${roles.join(' or ')}`);
    }
    next();
  };
}

export const requireStaff = authorize(Role.ADMIN, Role.LIBRARIAN);
export const requireAdmin = authorize(Role.ADMIN);

/**
 * Allows staff (Admin/Librarian) full access, but a Member only to their own
 * resources. `getOwnerMemberId` extracts the member id the route acts on.
 */
export function requireSelfOrStaff(getOwnerMemberId: (req: Request) => number | undefined) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    if (req.user.role === Role.ADMIN || req.user.role === Role.LIBRARIAN) return next();
    const owner = getOwnerMemberId(req);
    if (req.user.role === Role.MEMBER && owner !== undefined && owner === req.user.memberId) {
      return next();
    }
    throw new ForbiddenError();
  };
}
