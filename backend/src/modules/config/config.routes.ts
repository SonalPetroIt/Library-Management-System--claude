import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireStaff, requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import * as service from './config.service';
import { prisma } from '../../lib/prisma';
import {
  BOOK_CATEGORIES, LANGUAGES, ISSUE_REJECTION_REASONS, REQUEST_REJECTION_REASONS, ARCHIVE_REASONS,
} from '../../config/defaults';

const router = Router();

// Reference lists for form dropdowns (any authenticated user).
router.get('/reference', authenticate, asyncHandler(async (_req, res) => {
  const membershipTypes = await prisma.membershipType.findMany();
  res.json({
    categories: BOOK_CATEGORIES,
    languages: LANGUAGES,
    issueRejectionReasons: ISSUE_REJECTION_REASONS,
    requestRejectionReasons: REQUEST_REJECTION_REASONS,
    archiveReasons: ARCHIVE_REASONS,
    membershipTypes,
  });
}));

// System configuration (staff can read, admin can change — §5).
router.get('/', authenticate, requireStaff, asyncHandler(async (_req, res) => res.json(await service.listConfig())));

const updateSchema = z.object({ value: z.string() });
router.patch('/:key', authenticate, requireAdmin, validate(updateSchema), asyncHandler(async (req, res) =>
  res.json(await service.updateConfig(req.params.key, req.body.value)),
));

// Membership-type tuning (Admin) — BR-01/02/03/05
const mtSchema = z.object({
  borrowLimit: z.number().int().min(1).optional(),
  loanPeriodDays: z.number().int().min(1).optional(),
  maxRenewals: z.number().int().min(0).optional(),
  fineThreshold: z.number().nonnegative().optional(),
});
router.patch('/membership-types/:name', authenticate, requireAdmin, validate(mtSchema), asyncHandler(async (req, res) => {
  const updated = await prisma.membershipType.update({ where: { name: req.params.name as never }, data: req.body });
  res.json(updated);
}));

export default router;
