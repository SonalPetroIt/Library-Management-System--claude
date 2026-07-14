import { describe, it, expect } from 'vitest';
import { isbnSchema, createBookSchema } from '../src/modules/books/books.schema';
import { rejectIssueSchema } from '../src/modules/transactions/transactions.schema';
import { rejectRequestSchema } from '../src/modules/requests/requests.schema';

describe('ISBN validation (E2 §7.7)', () => {
  it('accepts 13-digit ISBNs (with hyphens)', () => {
    expect(isbnSchema.parse('978-0-13-235088-4')).toBe('9780132350884');
  });
  it('accepts 10-digit ISBNs', () => {
    expect(isbnSchema.parse('0132350882')).toBe('0132350882');
  });
  it('rejects invalid lengths', () => {
    expect(() => isbnSchema.parse('12345')).toThrow();
  });
});

describe('createBook validation (E1 mandatory fields)', () => {
  it('rejects when mandatory fields are missing', () => {
    const r = createBookSchema.safeParse({ isbn: '9780132350884', title: 'X' });
    expect(r.success).toBe(false);
  });
  it('accepts a fully specified book', () => {
    const r = createBookSchema.safeParse({
      isbn: '9780132350884', title: 'Clean Code', authors: 'R. Martin', publisher: 'PH',
      publicationYear: 2008, category: 'Technology', language: 'English', numberOfCopies: 2,
      shelfLocation: 'A-1', acquisitionDate: '2024-01-01',
    });
    expect(r.success).toBe(true);
  });
});

describe('issue rejection (BR-13)', () => {
  it('requires comments when reason is "Other"', () => {
    expect(rejectIssueSchema.safeParse({ reason: 'Other' }).success).toBe(false);
    expect(rejectIssueSchema.safeParse({ reason: 'Other', comments: 'Suspicious repeat' }).success).toBe(true);
  });
  it('allows other reasons without comments', () => {
    expect(rejectIssueSchema.safeParse({ reason: 'Book reserved by another member' }).success).toBe(true);
  });
});

describe('request rejection (BR-13)', () => {
  it('always requires comments', () => {
    expect(rejectRequestSchema.safeParse({ reason: 'Insufficient demand' }).success).toBe(false);
    expect(rejectRequestSchema.safeParse({ reason: 'Insufficient demand', comments: 'Only 1 request' }).success).toBe(true);
  });
});
