import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the config service so fine logic is testable without a database.
vi.mock('../src/modules/config/config.service', () => ({
  getNumber: vi.fn(async (key: string, fallback: number) => {
    const values: Record<string, number> = { fineRatePerDay: 5, lostPenaltyPercent: 10, lostFlatDefault: 500, damageCharge: 100 };
    return values[key] ?? fallback;
  }),
}));

import { calculateFine, calculateLostCharge, calculateDamageCharge } from '../src/modules/transactions/fines';

describe('fine calculation (BR-04)', () => {
  it('is zero when returned on or before the due date', async () => {
    const due = new Date('2026-07-10');
    expect((await calculateFine(due, new Date('2026-07-10'))).amount).toBe(0);
    expect((await calculateFine(due, new Date('2026-07-05'))).amount).toBe(0);
  });

  it('charges per day after the due date', async () => {
    const due = new Date('2026-07-10');
    const result = await calculateFine(due, new Date('2026-07-15'));
    expect(result.overdueDays).toBe(5);
    expect(result.amount).toBe(25); // 5 days * ₹5
  });
});

describe('lost-book charge (BR-06)', () => {
  it('is price + penalty%', async () => {
    expect(await calculateLostCharge(1000)).toBe(1100); // 1000 + 10%
  });
  it('falls back to a flat default when price is unknown (A15)', async () => {
    expect(await calculateLostCharge(null)).toBe(500);
  });
});

describe('damage charge', () => {
  it('returns the configured flat charge', async () => {
    expect(await calculateDamageCharge()).toBe(100);
  });
});
