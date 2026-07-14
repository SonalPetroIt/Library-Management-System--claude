import { Request, Response } from 'express';
import { Role } from '@prisma/client';
import * as service from './requests.service';
import { ForbiddenError, BadRequestError } from '../../lib/errors';

function memberIdFor(req: Request): number {
  if (req.user!.role === Role.MEMBER) {
    if (!req.user!.memberId) throw new ForbiddenError('No member profile linked');
    return req.user!.memberId;
  }
  const mid = Number(req.body.memberId);
  if (!mid) throw new BadRequestError('memberId is required for staff-created requests');
  return mid;
}

export async function create(req: Request, res: Response) {
  const memberId = memberIdFor(req);
  const result = await service.createRequest(memberId, req.body, req.user!, req.ip);
  res.status(result.duplicate ? 200 : 201).json(result);
}

export async function vote(req: Request, res: Response) {
  const memberId = memberIdFor(req);
  res.json(await service.voteRequest(Number(req.params.id), memberId, req.user!));
}

export async function list(req: Request, res: Response) {
  const memberScope = req.user!.role === Role.MEMBER ? req.user!.memberId ?? -1 : undefined;
  res.json(await service.listRequests(req.query as Record<string, unknown>, memberScope));
}

export async function getById(req: Request, res: Response) {
  const r = await service.getRequest(Number(req.params.id));
  if (req.user!.role === Role.MEMBER && r.member.code && r.memberId !== req.user!.memberId) throw new ForbiddenError();
  res.json(r);
}

export async function startReview(req: Request, res: Response) {
  res.json(await service.startReview(Number(req.params.id), req.user!, req.ip));
}

export async function approve(req: Request, res: Response) {
  res.json(await service.approveRequest(Number(req.params.id), req.body.estimatedCost, req.body.comments, req.user!, req.ip));
}

export async function adminDecision(req: Request, res: Response) {
  res.json(await service.adminDecision(Number(req.params.id), req.body.decision, req.body.comments, req.body.reason, req.user!, req.ip));
}

export async function reject(req: Request, res: Response) {
  res.json(await service.rejectRequest(Number(req.params.id), req.body.reason, req.body.comments, req.user!, req.ip));
}

export async function cancel(req: Request, res: Response) {
  res.json(await service.cancelRequest(Number(req.params.id), req.user!, req.ip));
}

export async function procure(req: Request, res: Response) {
  res.status(201).json(await service.markProcured(Number(req.params.id), req.body, req.user!, req.ip));
}

export async function prSummary(req: Request, res: Response) {
  const r = await service.getRequest(Number(req.params.id));
  res.json(service.buildPrSummary(r));
}
