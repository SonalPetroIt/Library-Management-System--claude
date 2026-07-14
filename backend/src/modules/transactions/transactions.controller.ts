import { Request, Response } from 'express';
import * as service from './transactions.service';
import { ForbiddenError } from '../../lib/errors';
import { Role } from '@prisma/client';

export async function requestIssue(req: Request, res: Response) {
  const txn = await service.requestIssue(req.body.bookId, req.user!, req.body.memberId, req.ip);
  res.status(201).json(txn);
}

export async function eligibility(req: Request, res: Response) {
  res.json(await service.getEligibilityForTransaction(Number(req.params.id)));
}

export async function approve(req: Request, res: Response) {
  res.json(await service.approveIssue(Number(req.params.id), req.body.dueDate, req.user!, req.ip));
}

export async function reject(req: Request, res: Response) {
  res.json(await service.rejectIssue(Number(req.params.id), req.body.reason, req.body.comments, req.user!, req.ip));
}

export async function renew(req: Request, res: Response) {
  res.json(await service.renewIssue(Number(req.params.id), req.user!, req.ip));
}

export async function returnBook(req: Request, res: Response) {
  res.json(await service.returnBook(Number(req.params.id), req.body, req.user!, req.ip));
}

export async function list(req: Request, res: Response) {
  const memberScope = req.user!.role === Role.MEMBER ? req.user!.memberId ?? -1 : undefined;
  res.json(await service.listTransactions(req.query as Record<string, unknown>, memberScope));
}

export async function getById(req: Request, res: Response) {
  const txn = await service.getTransaction(Number(req.params.id));
  if (req.user!.role === Role.MEMBER && txn.memberId !== req.user!.memberId) throw new ForbiddenError();
  res.json(txn);
}

export async function dashboard(_req: Request, res: Response) {
  res.json(await service.dashboardStats());
}
