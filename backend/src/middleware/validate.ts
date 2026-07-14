import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { BadRequestError } from '../lib/errors';

type Part = 'body' | 'query' | 'params';

/** Validates and coerces a request part against a Zod schema (edge validation). */
export function validate(schema: ZodSchema, part: Part = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const parsed = schema.parse(req[part]);
      // query/params are read-only getters in Express 5; assign safely
      Object.defineProperty(req, part, { value: parsed, writable: true, configurable: true });
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Validation failed', {
          issues: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
        });
      }
      throw err;
    }
  };
}
