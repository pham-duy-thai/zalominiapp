import { Router } from 'express';
import { z } from 'zod';
import { endpoint, id } from '../../utils/http';
import { staff } from '../../utils/access';
import * as service from './invoices.service';
export const invoiceRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/invoices');
route(invoiceRoutes, 'get', '/', 'List invoices', ['ADMIN', 'STAFF', 'PATIENT'], async (r, a) =>
  service.list(a, r.query),
);
route(invoiceRoutes, 'get', '/:id', 'Invoice detail', ['ADMIN', 'STAFF', 'PATIENT'], async (r, a) =>
  service.get(a, id.parse(r.params.id)),
);
route(
  invoiceRoutes,
  'post',
  '/',
  'Create invoice from line items',
  staff,
  async (r, a) => service.create(a, r.body),
  z
    .object({
      patientId: id,
      items: z
        .array(
          z
            .object({
              description: z.string().min(1).max(255),
              quantity: z.number().int().min(1).max(10000),
              unitPrice: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/),
            })
            .strict(),
        )
        .min(1)
        .max(100),
    })
    .strict(),
  201,
);
