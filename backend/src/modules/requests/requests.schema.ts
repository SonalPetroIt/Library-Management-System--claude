import { z } from 'zod';
import { REQUEST_REJECTION_REASONS } from '../../config/defaults';

export const createRequestSchema = z.object({
  title: z.string().min(1).max(300),
  authors: z.string().min(1).max(300),
  isbn: z.string().max(20).optional(),
  publisherEdition: z.string().max(200).optional(),
  category: z.string().min(1).max(100),
  reason: z.string().min(5).max(2000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  force: z.boolean().optional(), // proceed despite duplicate warning
});

export const reviewSchema = z.object({});

export const approveRequestSchema = z.object({
  estimatedCost: z.number().nonnegative(),
  comments: z.string().max(1000).optional(),
});

export const rejectRequestSchema = z
  .object({
    reason: z.enum(REQUEST_REJECTION_REASONS as [string, ...string[]]),
    comments: z.string().min(1, 'Comments are mandatory').max(1000),
  });

export const adminDecisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT', 'SEND_BACK']),
    comments: z.string().max(1000).optional(),
    reason: z.string().max(200).optional(),
  })
  .refine((d) => d.decision !== 'REJECT' || (d.comments && d.comments.trim().length > 0), {
    message: 'Comments are mandatory when rejecting',
    path: ['comments'],
  });

// Add-to-catalogue payload reuses the book create shape (§9.7 step 7).
export { createBookSchema as procureBookSchema } from '../books/books.schema';
