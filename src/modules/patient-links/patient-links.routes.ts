import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { endpoint, id } from '../../utils/http';
import { staff } from '../../utils/access';
import * as service from './patient-links.service';
import { db } from '../../config/database';
import { permit, audit } from '../../utils/access';
export const patientLinkRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/patient-links');
route(
  patientLinkRoutes,
  'get',
  '/',
  'List verified linked patient profiles',
  ['PATIENT'],
  async (_r, a) => service.linkedPatients(a),
);
route(
  patientLinkRoutes,
  'get',
  '/patients/:patientId',
  'Staff: view associations for patient',
  staff,
  async (r, a) => {
    permit(a, staff);
    const patientId = id.parse(r.params.patientId);
    const links = await db.patientLink.findMany({
      where: { patientId },
      select: { id: true, userId: true, relationship: true, createdAt: true, revokedAt: true },
    });
    await audit(db, a, 'PATIENT_LINK_LIST', patientId);
    return links;
  },
);
patientLinkRoutes.use(
  rateLimit({
    windowMs: 15 * 60000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      data: null,
      message: 'Too many linking attempts',
      meta: { code: 'RATE_LIMITED' },
    },
  }),
);
route(
  patientLinkRoutes,
  'post',
  '/',
  'Link a patient using a hospital-issued single-use code',
  ['PATIENT'],
  async (r, a) => service.link(a, r.body.linkCode),
  z.object({ linkCode: z.string().regex(/^MA-[A-Za-z0-9_-]{43}$/) }).strict(),
  201,
);
route(
  patientLinkRoutes,
  'post',
  '/invitations',
  'Staff: issue code after verifying identity/representation',
  staff,
  async (r, a) => service.invite(a, r.body.patientId, r.body.relationship, r.body.expiresInMinutes),
  z
    .object({
      patientId: id,
      relationship: z.enum(['SELF', 'GUARDIAN']),
      expiresInMinutes: z.number().int().min(1).max(60).default(15),
    })
    .strict(),
  201,
);
route(
  patientLinkRoutes,
  'delete',
  '/:id',
  'Staff: revoke patient association',
  staff,
  async (r, a) => service.revoke(a, id.parse(r.params.id)),
);
