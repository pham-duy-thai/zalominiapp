import { Router } from 'express';
import { z } from 'zod';
import { allRoles, clinical } from '../../utils/access';
import { endpoint, id, paging, paged } from '../../utils/http';
import { db } from '../../config/database';
import { labResults as service } from './lab-results.service';
export const labResultRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/lab-results');
route(labResultRoutes, 'get', '/tests', 'Lab test catalog', allRoles, async (r) => {
  const p = paging(r.query);
  const [data, total] = await db.$transaction([
    db.labTest.findMany({ skip: p.skip, take: p.limit, orderBy: { code: 'asc' } }),
    db.labTest.count(),
  ]);
  return paged(data, total, p);
});
route(labResultRoutes, 'get', '/', 'Accessible lab results', allRoles, async (r, a) =>
  service.list(a, r.query, r.query.recordId ? id.parse(r.query.recordId) : undefined),
);
route(labResultRoutes, 'get', '/:id', 'Lab result detail', allRoles, async (r, a) =>
  service.get(a, id.parse(r.params.id)),
);
route(
  labResultRoutes,
  'post',
  '/',
  'Create unpublished result',
  clinical,
  async (r, a) => service.create(a, r.body),
  z.object({ recordId: id, labTestId: id, value: z.string().min(1).max(255) }).strict(),
  201,
);
route(labResultRoutes, 'post', '/:id/publish', 'Publish result', clinical, async (r, a) =>
  service.publish(a, id.parse(r.params.id)),
);
