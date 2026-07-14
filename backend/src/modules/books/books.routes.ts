import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate, optionalAuth } from '../../middleware/auth';
import { requireStaff, requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { csvUpload } from '../../middleware/upload';
import * as c from './books.controller';
import { createBookSchema, updateBookSchema, addCopiesSchema, rejectBookSchema, searchBooksSchema } from './books.schema';

const router = Router();

// Public catalogue (Guest access — BRD §5, A6)
router.get('/', optionalAuth, validate(searchBooksSchema, 'query'), asyncHandler(c.search));

// Staff tools (place specific paths before :id)
router.get('/bulk/template', authenticate, requireStaff, asyncHandler(c.bulkTemplate));
router.post('/bulk', authenticate, requireStaff, csvUpload.single('file'), asyncHandler(c.bulkUpload));
router.get('/lookup/:isbn', authenticate, requireStaff, asyncHandler(c.lookup));

router.get('/:id', optionalAuth, asyncHandler(c.getById));

router.post('/', authenticate, requireStaff, validate(createBookSchema), asyncHandler(c.create));
router.patch('/:id', authenticate, requireStaff, validate(updateBookSchema), asyncHandler(c.update));
router.post('/:id/copies', authenticate, requireStaff, validate(addCopiesSchema), asyncHandler(c.addCopies));

// Approval (Admin — A3/A24)
router.post('/:id/approve', authenticate, requireAdmin, asyncHandler(c.approve));
router.post('/:id/reject', authenticate, requireAdmin, validate(rejectBookSchema), asyncHandler(c.reject));

export default router;
