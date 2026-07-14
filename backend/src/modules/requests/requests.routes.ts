import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireStaff, requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import * as c from './requests.controller';
import {
  createRequestSchema, approveRequestSchema, rejectRequestSchema, adminDecisionSchema, procureBookSchema,
} from './requests.schema';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(c.list));
router.post('/', validate(createRequestSchema), asyncHandler(c.create));
router.get('/:id', asyncHandler(c.getById));
router.post('/:id/vote', asyncHandler(c.vote));
router.post('/:id/cancel', asyncHandler(c.cancel));

// Librarian review workflow
router.post('/:id/review', requireStaff, asyncHandler(c.startReview));
router.post('/:id/approve', requireStaff, validate(approveRequestSchema), asyncHandler(c.approve));
router.post('/:id/reject', requireStaff, validate(rejectRequestSchema), asyncHandler(c.reject));
router.get('/:id/pr-summary', requireStaff, asyncHandler(c.prSummary));
router.post('/:id/procure', requireStaff, validate(procureBookSchema), asyncHandler(c.procure));

// Admin decision on escalated (high-value) requests
router.post('/:id/admin-decision', requireAdmin, validate(adminDecisionSchema), asyncHandler(c.adminDecision));

export default router;
