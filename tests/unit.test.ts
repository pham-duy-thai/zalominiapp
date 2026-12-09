import { afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app';
import { db } from '../src/config/database';
import { validateSlot, checkTransition } from '../src/modules/appointments/appointments.service';
import { checkQueueTransition, hospitalDate } from '../src/modules/queue/queue.service';
import { invoiceTotal } from '../src/modules/invoices/invoices.service';
import { createPatient } from '../src/modules/patients/patients.validation';
import { patientScope, recordScope, permit } from '../src/utils/access';
import { labScope } from '../src/modules/lab-results/lab-results.service';
import { env } from '../src/config/env';
const app = createApp();
afterAll(() => db.$disconnect());
describe('HTTP without database', () => {
  it('trusts forwarding headers only from the configured local reverse proxy', () => {
    const previous = env.TRUST_PROXY;
    try {
      env.TRUST_PROXY = 'loopback';
      const trusted = createApp().get('trust proxy fn') as (ip: string) => boolean;
      expect(trusted('127.0.0.1')).toBe(true);
      expect(trusted('203.0.113.10')).toBe(false);
      env.TRUST_PROXY = 'false';
      const direct = createApp().get('trust proxy fn') as (ip: string) => boolean;
      expect(direct('127.0.0.1')).toBe(false);
    } finally {
      env.TRUST_PROXY = previous;
    }
  });
  it('health and API documentation', async () => {
    expect((await request(app).get('/health')).body.data.status).toBe('ok');
    const r = await request(app).get('/api-docs.json');
    expect(r.status).toBe(200);
    expect(r.body.paths['/api/v1/appointments']).toBeDefined();
    expect(r.body.paths['/api/v1/lab-results/{id}/publish']).toBeDefined();
    expect(
      r.body.paths['/api/v1/payments/mock'].post.parameters.some(
        (p: { name: string }) => p.name === 'Idempotency-Key',
      ),
    ).toBe(true);
  });
  it('rejects unauthenticated and expired JWT access', async () => {
    expect((await request(app).get('/api/v1/patients')).status).toBe(401);
    const token = jwt.sign({}, process.env.JWT_ACCESS_SECRET!, {
      expiresIn: -1,
      issuer: 'hospital-api',
      audience: 'hospital-client',
    });
    expect(
      (await request(app).get('/api/v1/patients').auth(token, { type: 'bearer' })).status,
    ).toBe(401);
  });
  it('validation, invalid JSON, not found and CORS errors use envelope', async () => {
    const r = await request(app).post('/api/v1/auth/login').send({ email: 'bad', password: '' });
    expect(r.status).toBe(422);
    expect(r.body.meta.code).toBe('VALIDATION_ERROR');
    expect(
      (
        await request(app)
          .post('/api/v1/auth/login')
          .set('Content-Type', 'application/json')
          .send('{')
      ).status,
    ).toBe(400);
    expect((await request(app).get('/missing')).status).toBe(404);
    expect(
      (await request(app).get('/health').set('Origin', 'https://untrusted.invalid')).status,
    ).toBe(403);
  });
  it('rejects a client-provided Zalo ID as authentication proof', async () => {
    expect(
      (await request(app).post('/api/v1/auth/zalo').send({ zaloUserId: 'spoofed' })).status,
    ).toBe(422);
  });
});
describe('business invariants', () => {
  it('slot aligns with schedule boundaries', () => {
    const s = {
      startsAt: new Date('2030-01-01T00:00:00Z'),
      endsAt: new Date('2030-01-01T01:00:00Z'),
      slotMinutes: 30,
    };
    expect(() => validateSlot(s, new Date('2030-01-01T00:30:00Z'))).not.toThrow();
    for (const time of ['00:15', '01:00', '23:30'])
      expect(() => validateSlot(s, new Date(`2030-01-01T${time}:00Z`))).toThrow();
  });
  it('terminal appointment and queue states cannot be reopened', () => {
    expect(() => checkTransition('PENDING', 'CONFIRMED')).not.toThrow();
    expect(() => checkTransition('COMPLETED', 'CANCELLED')).toThrow();
    expect(() => checkTransition('PENDING', 'COMPLETED')).toThrow();
    expect(() => checkQueueTransition('WAITING', 'COMPLETED')).toThrow();
    expect(() => checkQueueTransition('SERVING', 'COMPLETED')).not.toThrow();
  });
  it('money uses decimal arithmetic', () => {
    expect(
      invoiceTotal([
        { quantity: 3, unitPrice: '0.10' },
        { quantity: 1, unitPrice: '0.20' },
      ]).toFixed(2),
    ).toBe('0.50');
  });
  it('Vietnam local queue date crosses UTC midnight correctly', () => {
    expect(hospitalDate(new Date('2030-01-01T18:00:00Z')).toISOString()).toBe(
      '2030-01-02T00:00:00.000Z',
    );
  });
  it('patient cannot widen scopes or assign account through profile payload', () => {
    const a = { id: 'owner', role: 'PATIENT' as const, patientId: 'active' };
    expect(patientScope(a)).toMatchObject({
      OR: [{ userId: 'owner' }, { links: { some: { userId: 'owner', revokedAt: null } } }],
    });
    expect(recordScope(a)).toMatchObject({
      patient: { AND: [{ id: 'active' }, { active: true }] },
      published: true,
    });
    expect(labScope(a)).toMatchObject({ publishedAt: { not: null } });
    expect(() => permit(a, ['ADMIN'])).toThrow();
    expect(() =>
      createPatient.parse({ fullName: 'AB', dateOfBirth: '2999-01-01', gender: 'MALE', code: 'T' }),
    ).toThrow();
  });
});
