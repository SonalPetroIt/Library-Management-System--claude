import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as service from './reservations.service';
import { ForbiddenError, BadRequestError } from '../../lib/errors';

const router = Router();
router.use(authenticate);

const createSchema = z.object({ bookId: z.number().int().positive(), memberId: z.number().int().positive().optional() });

router.get('/', asyncHandler(async (req, res) => {
  const memberScope = req.user!.role === Role.MEMBER ? req.user!.memberId ?? -1 : undefined;
  res.json(await service.listReservations(req.query as Record<string, unknown>, memberScope));
}));

router.post('/', validate(createSchema), asyncHandler(async (req, res) => {
  let memberId = req.body.memberId as number | undefined;
  if (req.user!.role === Role.MEMBER) {
    if (!req.user!.memberId) throw new ForbiddenError('No member profile linked');
    memberId = req.user!.memberId;
  }
  if (!memberId) throw new BadRequestError('memberId is required');
  res.status(201).json(await service.createReservation(memberId, req.body.bookId, req.user!, req.ip));
}));

router.post('/:id/cancel', asyncHandler(async (req, res) => {
  res.json(await service.cancelReservation(Number(req.params.id), req.user!, req.ip));
}));

export default router;
