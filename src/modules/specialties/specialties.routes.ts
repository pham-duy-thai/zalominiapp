import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../config/database';
import { allRoles, audit, permit } from '../../utils/access';
import { endpoint, id, paging, paged } from '../../utils/http';
import { found } from '../../utils/errors';
export const specialtyRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/specialties');
const fields = z
  .object({
    name: z.string().min(2).max(120),
    description: z.string().max(5000).optional(),
    active: z.boolean().optional(),
  })
  .strict();
route(specialtyRoutes, 'get', '/', 'Search specialties', allRoles, async (r) => {
  const p = paging(r.query);
  const where = { active: true, ...(p.search ? { name: { contains: p.search } } : {}) };
  const [data, total] = await db.$transaction([
    db.specialty.findMany({ where, skip: p.skip, take: p.limit, orderBy: { name: 'asc' } }),
    db.specialty.count({ where }),
  ]);
  return paged(data, total, p);
});
route(specialtyRoutes, 'get', '/:id', 'Specialty detail', allRoles, async (r) =>
  found(await db.specialty.findFirst({ where: { id: id.parse(r.params.id), active: true } })),
);
route(
  specialtyRoutes,
  'post',
  '/',
  'Create specialty',
  ['ADMIN'],
  async (r, a) => {
    permit(a, ['ADMIN']);
    return transaction(async (tx) => {
      const data = await tx.specialty.create({ data: r.body });
      await audit(tx, a, 'SPECIALTY_CREATE', data.id);
      return data;
    });
  },
  fields,
  201,
);
route(
  specialtyRoutes,
  'patch',
  '/:id',
  'Update specialty',
  ['ADMIN'],
  async (r, a) => {
    permit(a, ['ADMIN']);
    return transaction(async (tx) => {
      const data = await tx.specialty.update({
        where: { id: id.parse(r.params.id) },
        data: r.body,
      });
      await audit(tx, a, 'SPECIALTY_UPDATE', data.id);
      return data;
    });
  },
  fields.partial().refine((v) => Object.keys(v).length > 0),
);
route(specialtyRoutes, 'delete', '/:id', 'Deactivate specialty', ['ADMIN'], async (r, a) => {
  permit(a, ['ADMIN']);
  return transaction(async (tx) => {
    const data = await tx.specialty.update({
      where: { id: id.parse(r.params.id) },
      data: { active: false },
    });
    await audit(tx, a, 'SPECIALTY_DEACTIVATE', data.id);
    return null;
  });
});
