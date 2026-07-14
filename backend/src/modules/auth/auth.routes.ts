import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../lib/async-handler';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import * as controller from './auth.controller';
import { loginSchema, registerSchema, changePasswordSchema } from './auth.schema';

const router = Router();

// Throttle credential endpoints (security hardening).
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });

router.post('/login', authLimiter, validate(loginSchema), asyncHandler(controller.login));
router.post('/register', authLimiter, validate(registerSchema), asyncHandler(controller.register));
router.post('/refresh', asyncHandler(controller.refresh));
router.post('/logout', asyncHandler(controller.logout));
router.get('/me', authenticate, asyncHandler(controller.me));
router.post('/change-password', authenticate, validate(changePasswordSchema), asyncHandler(controller.changePassword));

export default router;
