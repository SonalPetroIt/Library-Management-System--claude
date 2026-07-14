import { differenceInCalendarDays } from 'date-fns';
import { getNumber } from '../config/config.service';

/**
 * Overdue fine (BR-04): charged per day starting the day AFTER the due date.
 * overdueDays = max(0, returnDate - dueDate).
 */
export async function calculateFine(dueDate: Date, returnDate: Date): Promise<{ overdueDays: number; amount: number }> {
  const overdueDays = Math.max(0, differenceInCalendarDays(returnDate, dueDate));
  const rate = await getNumber('fineRatePerDay', 5);
  return { overdueDays, amount: overdueDays * rate };
}

/** Lost-book charge (BR-06): price + penalty%. Flat default when price unknown (A15). */
export async function calculateLostCharge(price: number | null | undefined): Promise<number> {
  if (price == null) return getNumber('lostFlatDefault', 500);
  const penaltyPct = await getNumber('lostPenaltyPercent', 10);
  return Math.round((price + (price * penaltyPct) / 100) * 100) / 100;
}

/** Damaged-return charge (A15). */
export async function calculateDamageCharge(): Promise<number> {
  return getNumber('damageCharge', 100);
}
