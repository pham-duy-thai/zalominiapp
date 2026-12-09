import { Router } from 'express';
import { z } from 'zod';
import { endpoint, id, paging, paged } from '../../utils/http';
import { db } from '../../config/database';
import { passwordValue } from '../../utils/validation';
import * as service from './users.service';
export const userRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/users');
route(userRoutes, 'get', '/', 'Admin account list', ['ADMIN'], async (r, a) =>
  service.list(a, r.query),
);
route(
  userRoutes,
  'get',
  '/audit-logs',
  'Audit events without clinical payload',
  ['ADMIN'],
  async (r) => {
    const p = paging(r.query);
    const [data, total] = await db.$transaction([
      db.auditLog.findMany({
        skip: p.skip,
        take: p.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      db.auditLog.count(),
    ]);
    return paged(data, total, p);
  },
);
route(
  userRoutes,
  'post',
  '/',
  'Create account',
  ['ADMIN'],
  async (r, a) => service.create(a, r.body),
  z
    .object({
      email: z
        .email()
        .max(191)
        .transform((s) => s.toLowerCase()),
      password: passwordValue.refine(
        (v) => v.length >= 12,
        'Password must have at least 12 characters',
      ),
      role: z.enum(['ADMIN', 'STAFF', 'DOCTOR', 'PATIENT']),
    })
    .strict(),
  201,
);
route(
  userRoutes,
  'patch',
  '/:id',
  'Activate or deactivate account',
  ['ADMIN'],
  async (r, a) => service.update(a, id.parse(r.params.id), r.body),
  z.object({ active: z.boolean() }).strict(),
);
