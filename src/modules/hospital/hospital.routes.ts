import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../config/database';
import { audit, permit } from '../../utils/access';
import { endpoint } from '../../utils/http';
import { found } from '../../utils/errors';
export const hospitalRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/hospital');
route(hospitalRoutes, 'get', '/', 'Hospital contact information', null, async () =>
  found(await db.hospitalInfo.findUnique({ where: { id: 1 } })),
);
route(
  hospitalRoutes,
  'patch',
  '/',
  'Update hospital information',
  ['ADMIN'],
  async (r, a) => {
    permit(a, ['ADMIN']);
    return transaction(async (tx) => {
      const data = await tx.hospitalInfo.upsert({
        where: { id: 1 },
        create: { id: 1, ...r.body },
        update: r.body,
      });
      await audit(tx, a, 'HOSPITAL_UPDATE', '1');
      return data;
    });
  },
  z
    .object({
      name: z.string().min(1).max(120),
      address: z.string().min(1).max(255),
      phone: z.string().min(1).max(40),
      email: z.email().max(191),
      workingHours: z.string().min(1).max(500),
      serviceInfo: z.string().trim().max(3000).nullable().optional(),
      pricingInfo: z.string().trim().max(3000).nullable().optional(),
    })
    .strict(),
);
