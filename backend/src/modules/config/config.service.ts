import { prisma } from '../../lib/prisma';
import { NotFoundError, BadRequestError } from '../../lib/errors';

/**
 * SystemConfig accessor with a short-lived in-process cache. All BRD
 * "configurable" thresholds are read through here so business users can tune
 * them without a deploy.
 */
const CACHE_TTL_MS = 30_000;
let cache: { at: number; map: Map<string, { value: string; valueType: string }> } | null = null;

async function loadAll() {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.map;
  const rows = await prisma.systemConfig.findMany();
  const map = new Map(rows.map((r) => [r.key, { value: r.value, valueType: r.valueType }]));
  cache = { at: Date.now(), map };
  return map;
}

export function invalidateConfigCache() {
  cache = null;
}

export async function getNumber(key: string, fallback: number): Promise<number> {
  const map = await loadAll();
  const row = map.get(key);
  return row ? Number(row.value) : fallback;
}

export async function getBool(key: string, fallback: boolean): Promise<boolean> {
  const map = await loadAll();
  const row = map.get(key);
  return row ? row.value === 'true' : fallback;
}

export async function getString(key: string, fallback: string): Promise<string> {
  const map = await loadAll();
  const row = map.get(key);
  return row ? row.value : fallback;
}

export async function listConfig() {
  return prisma.systemConfig.findMany({ orderBy: { key: 'asc' } });
}

export async function updateConfig(key: string, value: string) {
  const existing = await prisma.systemConfig.findUnique({ where: { key } });
  if (!existing) throw new NotFoundError(`Config key '${key}' not found`);

  // validate typed values
  if (existing.valueType === 'number') {
    const n = Number(value);
    if (Number.isNaN(n)) throw new BadRequestError(`'${key}' must be a number`);
    // E3 §10.7 — reject non-positive archive age and similar
    if (key === 'archiveAgeYears' && n <= 0) {
      throw new BadRequestError('archiveAgeYears must be greater than 0');
    }
  }
  if (existing.valueType === 'boolean' && value !== 'true' && value !== 'false') {
    throw new BadRequestError(`'${key}' must be 'true' or 'false'`);
  }

  const updated = await prisma.systemConfig.update({ where: { key }, data: { value } });
  invalidateConfigCache();
  return updated;
}
