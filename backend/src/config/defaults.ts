/**
 * Default values for all BRD-configurable business rules. These seed the
 * SystemConfig table and are the single source of truth for rule tuning.
 * See docs/ASSUMPTIONS.md (A11–A24, A32).
 */

export type ConfigDef = {
  key: string;
  value: string;
  valueType: 'number' | 'string' | 'boolean';
  description: string;
};

export const CONFIG_DEFAULTS: ConfigDef[] = [
  { key: 'fineRatePerDay', value: '5', valueType: 'number', description: 'Overdue fine per day (BR-04)' },
  { key: 'lostPenaltyPercent', value: '10', valueType: 'number', description: 'Lost-book penalty % of price (BR-06)' },
  { key: 'lostFlatDefault', value: '500', valueType: 'number', description: 'Lost charge when price unknown' },
  { key: 'damageCharge', value: '100', valueType: 'number', description: 'Damaged-return charge' },
  { key: 'archiveAgeYears', value: '10', valueType: 'number', description: 'Auto-archive age threshold (BR-07)' },
  { key: 'overdueSuspensionDays', value: '30', valueType: 'number', description: 'Overdue days before auto-suspension (§8.10)' },
  { key: 'reservationHoldDays', value: '3', valueType: 'number', description: 'Days a reservation is held once available (A20)' },
  { key: 'maxOpenRequests', value: '5', valueType: 'number', description: 'Max open book requests per member (BR-14)' },
  { key: 'requestCostThreshold', value: '2000', valueType: 'number', description: 'High-value request threshold requiring Admin approval (BR-15)' },
  { key: 'bookAddApprovalRequired', value: 'false', valueType: 'boolean', description: 'Require Admin approval for new books (§7.5/A3)' },
  { key: 'dueReminderDaysBefore', value: '3', valueType: 'number', description: 'Days before due date to send reminder' },
  { key: 'reviewTurnaroundDays', value: '5', valueType: 'number', description: 'Expected request review turnaround (business days)' },
  { key: 'currency', value: '₹', valueType: 'string', description: 'Currency symbol (A32)' },
];

// Membership-type defaults (A11–A16). borrowLimit / loanPeriodDays / maxRenewals / fineThreshold.
export const MEMBERSHIP_TYPE_DEFAULTS = [
  { name: 'STUDENT', borrowLimit: 5, loanPeriodDays: 14, maxRenewals: 2, fineThreshold: 100 },
  { name: 'FACULTY', borrowLimit: 10, loanPeriodDays: 30, maxRenewals: 2, fineThreshold: 200 },
  { name: 'PUBLIC', borrowLimit: 5, loanPeriodDays: 14, maxRenewals: 2, fineThreshold: 100 },
  { name: 'PREMIUM', borrowLimit: 10, loanPeriodDays: 21, maxRenewals: 3, fineThreshold: 300 },
] as const;

export const BOOK_CATEGORIES = [
  'Fiction', 'Non-fiction', 'Science', 'History', 'Technology',
  'Biography', 'Children', 'Reference', 'Arts', 'Business',
];

export const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'French', 'Spanish', 'German'];

export const ISSUE_REJECTION_REASONS = [
  'Eligibility check failed',
  'Incorrect book / member identification',
  'Book reserved by another member',
  'Book visibly damaged at counter — needs inspection',
  'Member unable to produce a valid library ID',
  'Suspicious activity',
  'Other',
];

export const REQUEST_REJECTION_REASONS = [
  'Already available in the catalogue',
  'Out of collection policy / scope',
  'Out of print or not available from suppliers',
  'Exceeds available budget for the period',
  'Insufficient demand',
  'Duplicate request',
  'Procurement failed',
  'Other',
];

export const ARCHIVE_REASONS = ['Outdated', 'Damaged', 'Low Usage', 'Other'];
