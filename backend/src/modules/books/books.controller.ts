import { Request, Response } from 'express';
import { stringify } from 'csv-stringify/sync';
import * as service from './books.service';
import { BadRequestError, NotFoundError } from '../../lib/errors';

export async function search(req: Request, res: Response) {
  res.json(await service.searchBooks(req.query as Record<string, unknown>, req.user));
}

export async function getById(req: Request, res: Response) {
  res.json(await service.getBook(Number(req.params.id), req.user));
}

export async function lookup(req: Request, res: Response) {
  const book = await service.lookupByIsbn(req.params.isbn.replace(/[\s-]/g, ''));
  res.json({ found: !!book, book });
}

export async function create(req: Request, res: Response) {
  const book = await service.createBook(req.body, req.user!, req.ip);
  res.status(201).json(book);
}

export async function addCopies(req: Request, res: Response) {
  const book = await service.addCopies(Number(req.params.id), req.body.additionalCopies, req.body.shelfLocation, req.user!, req.ip);
  res.json(book);
}

export async function update(req: Request, res: Response) {
  res.json(await service.updateBook(Number(req.params.id), req.body, req.user!, req.ip));
}

export async function approve(req: Request, res: Response) {
  res.json(await service.approveBook(Number(req.params.id), req.user!, req.ip));
}

export async function reject(req: Request, res: Response) {
  res.json(await service.rejectBook(Number(req.params.id), req.body.comments, req.user!, req.ip));
}

export async function bulkTemplate(_req: Request, res: Response) {
  const csv = stringify([service.BULK_TEMPLATE_HEADERS]);
  res.header('Content-Type', 'text/csv');
  res.header('Content-Disposition', 'attachment; filename="book-bulk-template.csv"');
  res.send(csv);
}

export async function bulkUpload(req: Request, res: Response) {
  if (!req.file) throw new BadRequestError('Upload a CSV file in the "file" field');
  const csv = req.file.buffer.toString('utf-8');
  const result = await service.bulkUpload(csv, req.user!, req.ip);
  res.json(result);
}
