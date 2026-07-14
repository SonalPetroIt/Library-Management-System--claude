import { Request, Response } from 'express';
import * as service from './members.service';

export async function list(req: Request, res: Response) {
  res.json(await service.listMembers(req.query as Record<string, unknown>));
}

export async function getById(req: Request, res: Response) {
  res.json(await service.getMember(Number(req.params.id)));
}

export async function summary(req: Request, res: Response) {
  res.json(await service.getMemberSummary(Number(req.params.id)));
}

export async function create(req: Request, res: Response) {
  res.status(201).json(await service.createMember(req.body, req.user!, req.ip));
}

export async function update(req: Request, res: Response) {
  res.json(await service.updateMember(Number(req.params.id), req.body, req.user!, req.ip));
}

export async function setStatus(req: Request, res: Response) {
  res.json(await service.setStatus(Number(req.params.id), req.body.status, req.body.reason, req.user!, req.ip));
}
