import { Tx } from './prisma';

/**
 * Generates human-readable codes (BK-00001, MEM-00001 ...) using an atomic
 * per-prefix counter row. Must be called inside a transaction to avoid races (A3).
 */
export async function nextCode(tx: Tx, prefix: string, pad = 5): Promise<string> {
  const counter = await tx.counter.upsert({
    where: { prefix },
    create: { prefix, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix}-${String(counter.value).padStart(pad, '0')}`;
}

export const CODE_PREFIX = {
  BOOK: 'BK',
  MEMBER: 'MEM',
  REQUEST: 'REQ',
  TRANSACTION: 'TXN',
  RESERVATION: 'RSV',
} as const;
