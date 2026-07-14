import { Router } from 'express';
import { stringify } from 'csv-stringify/sync';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { requireStaff } from '../../middleware/rbac';
import * as r from './reports.service';

const router = Router();
router.use(authenticate, requireStaff); // reports are staff/admin (§5)

/** Wraps a report so ?format=csv returns a CSV download of the first array field. */
function report(handler: (q: Record<string, unknown>) => Promise<unknown>) {
  return asyncHandler(async (req, res) => {
    const data = await handler(req.query as Record<string, unknown>);
    if (req.query.format === 'csv') {
      const rows = Array.isArray(data)
        ? data
        : (Object.values(data as Record<string, unknown>).find((v) => Array.isArray(v)) as unknown[]) ?? [];
      const csv = stringify(rows as Record<string, unknown>[], { header: true });
      res.header('Content-Type', 'text/csv');
      res.header('Content-Disposition', 'attachment; filename="report.csv"');
      res.send(csv);
      return;
    }
    res.json(data);
  });
}

router.get('/issue-return-reject', report(r.issueReturnReject));
router.get('/overdue', report(r.overdueBooks));
router.get('/fine-collection', report(r.fineCollection));
router.get('/most-issued', report(r.mostIssued));
router.get('/member-activity', report(r.memberActivity));
router.get('/new-acquisitions', report(r.newAcquisitions));
router.get('/book-requests', report(r.bookRequestsReport));
router.get('/top-requested', report(r.topRequested));
router.get('/archive', report(r.archiveReport));
router.get('/inventory', report(r.inventory));

export default router;
