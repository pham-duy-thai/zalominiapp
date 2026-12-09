import { Router } from 'express';
import { endpoint, id } from '../../utils/http';
import { allRoles } from '../../utils/access';
import * as service from './appointments.service';
import { booking, statusChange } from './appointments.validation';
export const appointmentRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/appointments');
route(appointmentRoutes, 'get', '/', 'List my accessible appointments', allRoles, async (r, a) =>
  service.list(a, r.query),
);
route(appointmentRoutes, 'get', '/:id', 'Appointment detail', allRoles, async (r, a) =>
  service.get(a, id.parse(r.params.id)),
);
route(
  appointmentRoutes,
  'post',
  '/',
  'Book a slot',
  ['ADMIN', 'STAFF', 'PATIENT'],
  async (r, a) => service.book(a, r.body),
  booking,
  201,
);
route(
  appointmentRoutes,
  'patch',
  '/:id/status',
  'Change appointment status',
  allRoles,
  async (r, a) => service.change(a, id.parse(r.params.id), r.body.status),
  statusChange,
);
route(
  appointmentRoutes,
  'post',
  '/:id/cancel',
  'Cancel appointment',
  ['ADMIN', 'STAFF', 'PATIENT'],
  async (r, a) => service.change(a, id.parse(r.params.id), 'CANCELLED'),
);
