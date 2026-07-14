import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireStaff } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import * as c from './transactions.controller';
import { requestIssueSchema, approveIssueSchema, rejectIssueSchema, returnBookSchema } from './transactions.schema';

const router = Router();
router.use(authenticate);

router.get('/dashboard', requireStaff, asyncHandler(c.dashboard));

// Members and staff can list (members auto-scoped to their own).
router.get('/', asyncHandler(c.list));
router.get('/:id', asyncHandler(c.getById));

// Any authenticated user (member self-service, or staff on their behalf) creates a request.
router.post('/request', validate(requestIssueSchema), asyncHandler(c.requestIssue));

// Renewal allowed for member (own) or staff — service enforces ownership.
router.post('/:id/renew', asyncHandler(c.renew));

// Staff-only approval/rejection/return + eligibility view.
router.get('/:id/eligibility', requireStaff, asyncHandler(c.eligibility));
router.post('/:id/approve', requireStaff, validate(approveIssueSchema), asyncHandler(c.approve));
router.post('/:id/reject', requireStaff, validate(rejectIssueSchema), asyncHandler(c.reject));
router.post('/:id/return', requireStaff, validate(returnBookSchema), asyncHandler(c.returnBook));

export default router;
