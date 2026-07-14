import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireStaff, requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import * as service from './archive.service';
import { ARCHIVE_REASONS } from '../../config/defaults';

const router = Router();
router.use(authenticate);

const archiveSchema = z.object({
  reason: z.enum(ARCHIVE_REASONS as [string, ...string[]]),
  notes: z.string().max(1000).optional(),
});
const restoreSchema = z.object({ justification: z.string().min(1).max(1000) });

router.get('/', requireStaff, asyncHandler(async (req, res) => res.json(await service.listArchived(req.query as Record<string, unknown>))));

// Manual archive (§10.5) — Librarian or Admin
router.post('/books/:id/archive', requireStaff, validate(archiveSchema), asyncHandler(async (req, res) =>
  res.json(await service.archiveBook(Number(req.params.id), req.body.reason, req.body.notes, req.user!, req.ip)),
));

// Restore (§10.6, BR-10) — Admin only
router.post('/books/:id/restore', requireAdmin, validate(restoreSchema), asyncHandler(async (req, res) =>
  res.json(await service.restoreBook(Number(req.params.id), req.body.justification, req.user!, req.ip)),
));

export default router;
