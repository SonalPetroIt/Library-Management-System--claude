import { z } from 'zod';
import { ISSUE_REJECTION_REASONS } from '../../config/defaults';

export const requestIssueSchema = z.object({
  bookId: z.number().int().positive(),
  memberId: z.number().int().positive().optional(), // staff may specify; members implied from session
});

export const approveIssueSchema = z.object({
  dueDate: z.coerce.date().optional(), // librarian may confirm/override the computed due date
});

export const rejectIssueSchema = z
  .object({
    reason: z.enum(ISSUE_REJECTION_REASONS as [string, ...string[]]),
    comments: z.string().max(1000).optional(),
  })
  .refine((d) => d.reason !== 'Other' || (d.comments && d.comments.trim().length >= 10), {
    message: 'Comments (min 10 chars) are mandatory when reason is "Other"',
    path: ['comments'],
  })
  .refine((d) => !d.comments || d.comments.trim().length >= 10, {
    message: 'Comments must be at least 10 characters when provided',
    path: ['comments'],
  });

export const returnBookSchema = z.object({
  condition: z.enum(['GOOD', 'DAMAGED', 'LOST']).default('GOOD'),
  paymentMode: z.enum(['CASH', 'RECEIPT']).optional(),
  receiptNumber: z.string().max(50).optional(),
  waiveFine: z.boolean().optional(), // staff discretion
});
