import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireAdmin } from '../../middleware/rbac';
import { runArchiveJob } from '../../jobs/archive.job';
import { runOverdueJob } from '../../jobs/overdue.job';

const router = Router();
router.use(authenticate, requireAdmin);

// Manual job triggers (ops / testing). The scheduler runs these automatically.
router.post('/jobs/archive/run', asyncHandler(async (_req, res) => res.json(await runArchiveJob())));
router.post('/jobs/overdue/run', asyncHandler(async (_req, res) => res.json(await runOverdueJob())));

export default router;
