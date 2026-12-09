import { Router } from 'express';
import { endpoint, id } from '../../utils/http';
import { allRoles, staff } from '../../utils/access';
import { found } from '../../utils/errors';
import * as service from './patients.service';
import { createPatient, updatePatient } from './patients.validation';
export const patientRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/patients');
route(patientRoutes, 'get', '/me', 'My patient profile', ['PATIENT'], async (_r, a) =>
  service.get(a, found(a.patientId)),
);
route(
  patientRoutes,
  'patch',
  '/me',
  'Update my profile',
  ['PATIENT'],
  async (r, a) => service.update(a, found(a.patientId), r.body),
  updatePatient,
);
route(patientRoutes, 'get', '/', 'List accessible patients', allRoles, async (r, a) =>
  service.list(a, r.query),
);
route(
  patientRoutes,
  'post',
  '/',
  'Create patient',
  staff,
  async (r, a) => service.create(a, r.body),
  createPatient,
  201,
);
route(patientRoutes, 'get', '/:id', 'Patient detail', allRoles, async (r, a) =>
  service.get(a, id.parse(r.params.id)),
);
route(
  patientRoutes,
  'patch',
  '/:id',
  'Update patient',
  ['ADMIN', 'STAFF', 'PATIENT'],
  async (r, a) => service.update(a, id.parse(r.params.id), r.body),
  updatePatient,
);
route(patientRoutes, 'delete', '/:id', 'Deactivate patient', staff, async (r, a) =>
  service.remove(a, id.parse(r.params.id)),
);
