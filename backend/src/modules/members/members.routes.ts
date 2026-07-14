import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireStaff } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import * as c from './members.controller';
import { createMemberSchema, updateMemberSchema, memberStatusSchema } from './members.schema';

const router = Router();
router.use(authenticate);

// All member-directory operations are staff-only (members use /auth/me + own routes).
router.get('/', requireStaff, asyncHandler(c.list));
router.post('/', requireStaff, validate(createMemberSchema), asyncHandler(c.create));
router.get('/:id', requireStaff, asyncHandler(c.getById));
router.get('/:id/summary', requireStaff, asyncHandler(c.summary));
router.patch('/:id', requireStaff, validate(updateMemberSchema), asyncHandler(c.update));
router.post('/:id/status', requireStaff, validate(memberStatusSchema), asyncHandler(c.setStatus));

export default router;
