import { Router } from 'express';
import { z } from 'zod';
import { allRoles, clinical } from '../../utils/access';
import { endpoint, id } from '../../utils/http';
import { medicalRecords as service } from './medical-records.service';
export const medicalRecordRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/medical-records');
route(medicalRecordRoutes, 'get', '/', 'Accessible visit history', allRoles, async (r, a) =>
  service.list(a, r.query, r.query.patientId ? id.parse(r.query.patientId) : undefined),
);
route(medicalRecordRoutes, 'get', '/:id', 'Visit detail', allRoles, async (r, a) =>
  service.get(a, id.parse(r.params.id)),
);
route(
  medicalRecordRoutes,
  'post',
  '/',
  'Create visit record',
  clinical,
  async (r, a) => service.create(a, r.body),
  z
    .object({
      appointmentId: id,
      diagnosis: z.string().min(1).max(10000),
      treatment: z.string().min(1).max(10000),
      published: z.boolean().default(false),
    })
    .strict(),
  201,
);
route(medicalRecordRoutes, 'post', '/:id/publish', 'Publish visit record', clinical, async (r, a) =>
  service.publish(a, id.parse(r.params.id)),
);
