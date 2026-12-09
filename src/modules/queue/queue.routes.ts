import { Router } from 'express';
import { z } from 'zod';
import { endpoint, id } from '../../utils/http';
import { allRoles, staff } from '../../utils/access';
import * as service from './queue.service';
export const queueRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/queue');
route(queueRoutes, 'get', '/', 'Current number and accessible tickets', allRoles, async (r, a) => {
  const q = z.object({ date: z.iso.date(), room: z.string().min(1).max(40) }).parse(r.query);
  return service.list(a, new Date(q.date), q.room);
});
route(
  queueRoutes,
  'post',
  '/',
  'Issue ticket for confirmed appointment',
  staff,
  async (r, a) => service.issue(a, r.body.appointmentId),
  z.object({ appointmentId: id }).strict(),
  201,
);
route(
  queueRoutes,
  'patch',
  '/:id/status',
  'Advance ticket status',
  staff,
  async (r, a) => service.change(a, id.parse(r.params.id), r.body.status),
  z.object({ status: z.enum(['CALLED', 'SERVING', 'COMPLETED', 'CANCELLED']) }).strict(),
);
