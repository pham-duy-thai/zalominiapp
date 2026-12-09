import { Router } from 'express';
import { z } from 'zod';
import { endpoint, id } from '../../utils/http';
import { env } from '../../config/env';
import { assert } from '../../utils/errors';
import { payments } from './payments.service';
export const paymentRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/payments');
route(
  paymentRoutes,
  'get',
  '/',
  'Transaction history',
  ['ADMIN', 'STAFF', 'PATIENT'],
  async (r, a) => payments.list(a, r.query),
);
route(
  paymentRoutes,
  'post',
  '/mock',
  'MOCK payment; no real funds',
  ['ADMIN', 'STAFF', 'PATIENT'],
  async (r, a) => {
    assert(
      env.NODE_ENV !== 'production',
      403,
      'PAYMENT_UNAVAILABLE',
      'Online payment is unavailable',
    );
    return payments.pay(
      a,
      r.body.invoiceId,
      z
        .string()
        .min(8)
        .max(100)
        .regex(/^[A-Za-z0-9_-]+$/)
        .parse(r.headers['idempotency-key']),
    );
  },
  z.object({ invoiceId: id }).strict(),
);
