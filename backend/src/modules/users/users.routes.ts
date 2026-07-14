import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import * as service from './users.service';

const router = Router();
router.use(authenticate, requireAdmin); // user/role management is Admin-only (§5)

const createStaffSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  password: z.string().min(8),
  role: z.enum(['ADMIN', 'LIBRARIAN']),
});
const roleSchema = z.object({ role: z.enum(['ADMIN', 'LIBRARIAN']) });
const activeSchema = z.object({ isActive: z.boolean() });

router.get('/', asyncHandler(async (req, res) => res.json(await service.listUsers(req.query as Record<string, unknown>))));
router.post('/', validate(createStaffSchema), asyncHandler(async (req, res) => res.status(201).json(await service.createStaff(req.body, req.user!, req.ip))));
router.post('/:id/role', validate(roleSchema), asyncHandler(async (req, res) => res.json(await service.updateRole(Number(req.params.id), req.body.role, req.user!, req.ip))));
router.post('/:id/active', validate(activeSchema), asyncHandler(async (req, res) => res.json(await service.setActive(Number(req.params.id), req.body.isActive, req.user!, req.ip))));

export default router;
