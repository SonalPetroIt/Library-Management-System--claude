import { z } from 'zod';

// ISBN must be 10 or 13 digits (E2 §7.7). Allow hyphens/spaces then strip.
export const isbnSchema = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, ''))
  .refine((s) => /^\d{10}$/.test(s) || /^\d{13}$/.test(s), 'ISBN must be 10 or 13 digits');

const currentYear = new Date().getFullYear();

export const createBookSchema = z.object({
  isbn: isbnSchema,
  title: z.string().min(1).max(300),
  authors: z.string().min(1).max(300),
  publisher: z.string().min(1).max(200),
  publicationYear: z.number().int().min(1400).max(currentYear),
  edition: z.string().max(100).optional(),
  category: z.string().min(1).max(100),
  language: z.string().min(1).max(50),
  numberOfCopies: z.number().int().min(1).max(10000),
  shelfLocation: z.string().min(1).max(50),
  acquisitionDate: z.coerce.date(),
  price: z.number().nonnegative().optional(),
  description: z.string().max(4000).optional(),
});

export const updateBookSchema = createBookSchema.partial().omit({ isbn: true, numberOfCopies: true });

export const addCopiesSchema = z.object({
  additionalCopies: z.number().int().min(1).max(10000),
  shelfLocation: z.string().max(50).optional(),
});

export const rejectBookSchema = z.object({
  comments: z.string().min(10, 'Please provide a reason of at least 10 characters'),
});

export const searchBooksSchema = z.object({
  q: z.string().optional(),
  category: z.string().optional(),
  language: z.string().optional(),
  status: z.string().optional(),
  availableOnly: z.coerce.boolean().optional(),
  includeArchived: z.coerce.boolean().optional(),
  page: z.coerce.number().optional(),
  pageSize: z.coerce.number().optional(),
  sort: z.enum(['title', 'acquisitionDate', 'publicationYear']).optional(),
});

export type CreateBookInput = z.infer<typeof createBookSchema>;
