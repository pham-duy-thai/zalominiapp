import { Router, Request, Response } from 'express';
import { Role } from '../utils/types';
import { z } from 'zod';
import { authenticate, authorize } from '../middlewares/auth';
import { Actor } from './access';
export const id = z.string().uuid();
export const dateTime = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
export const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().max(120).optional(),
});
export function paging(query: unknown) {
  const p = pagination.parse(query);
  return { ...p, skip: (p.page - 1) * p.limit };
}
export function result(data: unknown, meta: unknown = null, message = 'OK') {
  return { success: true, data, message, meta };
}
export function paged<T>(data: T[], total: number, p: { page: number; limit: number }) {
  return { ...result(data), data, meta: { page: p.page, limit: p.limit, total } };
}
export const operations: {
  method: string;
  path: string;
  summary: string;
  roles: Role[] | null;
  body?: unknown;
}[] = [];
export function endpoint(
  router: Router,
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  summary: string,
  roles: Role[] | null,
  handler: (req: Request, actor: Actor) => Promise<unknown>,
  body?: z.ZodType,
  status = 200,
  prefix = '',
) {
  operations.push({
    method,
    path: prefix + path,
    summary,
    roles,
    body: body ? z.toJSONSchema(body, { unrepresentable: 'any' }) : undefined,
  });
  router[method](
    path,
    ...(roles ? [authenticate, authorize(roles)] : []),
    async (req: Request, res: Response) => {
      if (body) req.body = body.parse(req.body);
      const value = await handler(req, req.actor!);
      res
        .status(status)
        .json(value && typeof value === 'object' && 'success' in value ? value : result(value));
    },
  );
}
declare global {
  namespace Express {
    interface Request {
      actor?: Actor;
    }
  }
}
