import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireStaff } from '../../middleware/rbac';
import { listAudit } from './audit.service';
import { listNotifications } from '../notifications/notifications.service';

const router = Router();
router.use(authenticate, requireStaff);

router.get('/audit', asyncHandler(async (req, res) => res.json(await listAudit(req.query as Record<string, unknown>))));
router.get('/notifications', asyncHandler(async (req, res) => res.json(await listNotifications(req.query as Record<string, unknown>))));

export default router;
