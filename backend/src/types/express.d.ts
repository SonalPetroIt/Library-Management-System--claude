import { Role } from '@prisma/client';

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
  memberId?: number | null;
  fullName: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
