import { afterAll, afterEach, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app';
import { db } from '../src/config/database';
import { env } from '../src/config/env';
import { feedbackFilter } from '../src/modules/admin/admin.routes';
afterEach(() => vi.restoreAllMocks());
afterAll(() => db.$disconnect());
const app = createApp();
it('protects every administration read endpoint', async () => {
  for (const path of [
    'overview',
    'feedback',
    'appointments',
    'records',
    'results',
    'invoices',
    'notifications',
    'erp/status',
    'erp/schema',
    'erp/patients',
  ]) {
    expect((await request(app).get(`/api/v1/admin/${path}`)).status).toBe(401);
  }
});
it('denies patients access to administration even with a valid token', async () => {
  vi.spyOn(db.user, 'findUnique').mockResolvedValue({
    id: 'patient',
    active: true,
    role: 'PATIENT',
    tokenVersion: 0,
    patient: null,
    doctor: null,
  } as any);
  const token = jwt.sign({ version: 0 }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: 'patient',
    issuer: 'hospital-api',
    audience: 'hospital-client',
    expiresIn: '5m',
  });
  for (const path of [
    'overview',
    'feedback',
    'appointments',
    'records',
    'results',
    'invoices',
    'notifications',
    'erp/status',
    'erp/schema',
    'erp/patients',
  ]) {
    expect(
      (await request(app).get(`/api/v1/admin/${path}`).auth(token, { type: 'bearer' })).status,
    ).toBe(403);
  }
  expect(
    (
      await request(app)
        .post('/api/v1/admin/notifications')
        .auth(token, { type: 'bearer' })
        .send({})
    ).status,
  ).toBe(403);
});
it('validates feedback report dates and categories', () => {
  expect(feedbackFilter.safeParse({ from: '2026-11-14', to: '2026-11-01' }).success).toBe(false);
  expect(feedbackFilter.safeParse({ sentiment: 'unknown' }).success).toBe(false);
  expect(
    feedbackFilter.safeParse({ from: '2026-11-01', to: '2026-11-14', sentiment: 'neutral' })
      .success,
  ).toBe(true);
});
it('reserves ERP inspection for administrators rather than staff', async () => {
  vi.spyOn(db.user, 'findUnique').mockResolvedValue({
    id: 'staff',
    active: true,
    role: 'STAFF',
    tokenVersion: 0,
    patient: null,
    doctor: null,
  } as any);
  const token = jwt.sign({ version: 0 }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: 'staff',
    issuer: 'hospital-api',
    audience: 'hospital-client',
    expiresIn: '5m',
  });
  for (const path of ['status', 'schema', 'patients']) {
    expect(
      (await request(app).get(`/api/v1/admin/erp/${path}`).auth(token, { type: 'bearer' })).status,
    ).toBe(403);
  }
});
