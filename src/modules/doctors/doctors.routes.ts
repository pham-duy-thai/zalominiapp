import { Router } from 'express';
import { z } from 'zod';
import { endpoint, id, dateTime } from '../../utils/http';
import { allRoles, staff } from '../../utils/access';
import * as service from './doctors.service';
export const doctorRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/doctors');
const doctor = z
  .object({
    fullName: z.string().min(2).max(120),
    specialtyId: id,
    biography: z.string().max(5000).optional(),
    userId: id.optional(),
    active: z.boolean().optional(),
  })
  .strict();
const schedule = z
  .object({
    startsAt: dateTime,
    endsAt: dateTime,
    slotMinutes: z.number().int().min(5).max(240),
    capacity: z.number().int().min(1).max(100),
    room: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
    active: z.boolean().optional(),
  })
  .strict();
route(doctorRoutes, 'get', '/', 'Search doctors', allRoles, async (r) => service.list(r.query));
route(
  doctorRoutes,
  'post',
  '/',
  'Create doctor',
  ['ADMIN'],
  async (r, a) => service.save(a, r.body),
  doctor,
  201,
);
route(doctorRoutes, 'get', '/:id', 'Doctor detail', allRoles, async (r) =>
  service.detail(id.parse(r.params.id)),
);
route(
  doctorRoutes,
  'patch',
  '/:id',
  'Replace doctor fields',
  ['ADMIN'],
  async (r, a) => service.save(a, r.body, id.parse(r.params.id)),
  doctor,
);
route(doctorRoutes, 'delete', '/:id', 'Deactivate doctor', ['ADMIN'], async (r, a) =>
  service.deactivate(a, id.parse(r.params.id)),
);
route(
  doctorRoutes,
  'get',
  '/:id/schedules',
  'Doctor schedules; from/to ISO UTC',
  allRoles,
  async (r) => {
    const q = z.object({ from: dateTime, to: dateTime }).parse(r.query);
    return service.schedules(id.parse(r.params.id), q.from, q.to);
  },
);
route(
  doctorRoutes,
  'post',
  '/:id/schedules',
  'Create schedule',
  staff,
  async (r, a) => service.saveSchedule(a, id.parse(r.params.id), r.body),
  schedule,
  201,
);
route(
  doctorRoutes,
  'patch',
  '/:id/schedules/:scheduleId',
  'Update unbooked schedule',
  staff,
  async (r, a) =>
    service.saveSchedule(a, id.parse(r.params.id), r.body, id.parse(r.params.scheduleId)),
  schedule,
);
route(
  doctorRoutes,
  'get',
  '/:id/schedules/:scheduleId/slots',
  'Available slots',
  allRoles,
  async (r) => {
    const doctorId = id.parse(r.params.id);
    await service.detail(doctorId);
    const { db } = await import('../../config/database');
    const { found } = await import('../../utils/errors');
    found(
      await db.doctorSchedule.findFirst({ where: { id: id.parse(r.params.scheduleId), doctorId } }),
    );
    return service.slots(id.parse(r.params.scheduleId));
  },
);
