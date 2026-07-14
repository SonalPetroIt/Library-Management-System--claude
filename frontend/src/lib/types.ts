export type Role = 'ADMIN' | 'LIBRARIAN' | 'MEMBER';

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
  fullName: string;
  memberId?: number | null;
}

export interface Paginated<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface Book {
  id: number; code: string; isbn: string; title: string; authors: string; publisher: string;
  publicationYear: number; edition?: string; category: string; language: string;
  numberOfCopies: number; availableCopies: number; shelfLocation: string; acquisitionDate: string;
  price?: number; status: string; description?: string; coverImage?: string;
  archiveDate?: string; archiveReason?: string;
}

export interface Member {
  id: number; code: string; fullName: string; email: string; phone: string; address: string;
  status: string; startDate: string; endDate: string; membershipType?: { name: string; borrowLimit: number };
}

export interface Transaction {
  id: number; code: string; status: string; issueDate?: string; dueDate?: string; returnDate?: string;
  renewalCount: number; fineAmount: number; damageCharge: number; lostCharge: number; fineStatus: string;
  rejectionReason?: string; rejectionComments?: string; returnCondition?: string;
  book?: { code: string; title: string; authors: string }; member?: { code: string; fullName: string };
  bookId: number; memberId: number;
}

export interface EligibilityCheck { key: string; label: string; passed: boolean; message?: string; }
export interface Eligibility { checks: EligibilityCheck[]; allPassed: boolean; computedDueDate: string | null; }

export interface BookRequest {
  id: number; code: string; title: string; authors: string; isbn?: string; category: string;
  reason: string; priority: string; status: string; estimatedCost?: number; reviewerComments?: string;
  rejectionReason?: string; rejectionComments?: string; memberId: number;
  member?: { code: string; fullName: string; email?: string }; _count?: { votes: number };
}

export interface Reservation {
  id: number; code: string; status: string; queuePosition: number; reservedAt: string; expiresAt?: string;
  book?: { code: string; title: string; authors: string }; member?: { code: string; fullName: string };
  bookId: number; memberId: number;
}
