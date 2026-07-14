import { z } from 'zod';

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[a-z]/, 'Must contain a lowercase letter')
  .regex(/[A-Z]/, 'Must contain an uppercase letter')
  .regex(/[0-9]/, 'Must contain a digit')
  .regex(/[^a-zA-Z0-9]/, 'Must contain a symbol');

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// Public member self-registration (A6/A2)
export const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password,
  phone: z.string().min(7).max(20),
  address: z.string().min(3).max(300),
  membershipType: z.enum(['STUDENT', 'FACULTY', 'PUBLIC', 'PREMIUM']).default('PUBLIC'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: password,
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
