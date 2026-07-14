import { z } from 'zod';

// Staff-created member (comes with a login). Password optional → auto-generated.
export const createMemberSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20),
  address: z.string().min(3).max(300),
  membershipType: z.enum(['STUDENT', 'FACULTY', 'PUBLIC', 'PREMIUM']),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  password: z.string().min(8).optional(),
});

export const updateMemberSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(7).max(20).optional(),
  address: z.string().min(3).max(300).optional(),
  membershipType: z.enum(['STUDENT', 'FACULTY', 'PUBLIC', 'PREMIUM']).optional(),
  endDate: z.coerce.date().optional(),
});

export const memberStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'EXPIRED']),
  reason: z.string().max(300).optional(),
});
