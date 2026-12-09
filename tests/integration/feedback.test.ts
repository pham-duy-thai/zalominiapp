import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app';
import { db } from '../../src/config/database';
const app = createApp();
const adminId = randomUUID(),
  patientUserId = randomUUID();
const patientId = randomUUID(),
  reportPatientId = randomUUID();
const prefix = `FB-${randomUUID().slice(0, 8)}`;
const token = (id: string) =>
  jwt.sign({ version: 0 }, process.env.JWT_ACCESS_SECRET!, {
    subject: id,
    issuer: 'hospital-api',
    audience: 'hospital-client',
    expiresIn: '10m',
  });
beforeAll(async () => {
  if (process.env.RUN_INTEGRATION !== 'true') throw new Error('Use test:integration');
  await db.user.createMany({
    data: [
      { id: adminId, role: 'ADMIN' },
      { id: patientUserId, role: 'PATIENT' },
    ],
  });
  await db.patient.createMany({
    data: [
      {
        id: patientId,
        code: prefix,
        fullName: prefix,
        dateOfBirth: new Date('2000-01-01'),
        gender: 'OTHER',
      },
      {
        id: reportPatientId,
        code: prefix + '-dates',
        fullName: prefix + '-dates',
        dateOfBirth: new Date('2000-01-01'),
        gender: 'OTHER',
      },
    ],
  });
  await db.patientLink.create({ data: { userId: patientUserId, patientId, relationship: 'SELF' } });
  await db.satisfactionFeedback.createMany({
    data: [
      {
        userId: patientUserId,
        patientId: reportPatientId,
        rating: 4,
        comment: 'start included',
        createdAt: new Date('2026-11-13T17:00:00Z'),
      },
      {
        userId: patientUserId,
        patientId: reportPatientId,
        rating: 3,
        comment: 'inside',
        createdAt: new Date('2026-11-14T10:00:00Z'),
      },
      {
        userId: patientUserId,
        patientId: reportPatientId,
        rating: 2,
        comment: 'end excluded',
        createdAt: new Date('2026-11-14T17:00:00Z'),
      },
      {
        userId: patientUserId,
        patientId: reportPatientId,
        rating: 1,
        comment: 'before excluded',
        createdAt: new Date('2026-11-13T16:59:59Z'),
      },
    ],
  });
});
afterAll(async () => {
  await db.satisfactionFeedback.deleteMany({
    where: { patientId: { in: [patientId, reportPatientId] } },
  });
  await db.patientLink.deleteMany({ where: { patientId: { in: [patientId, reportPatientId] } } });
  await db.auditLog.deleteMany({ where: { userId: { in: [adminId, patientUserId] } } });
  await db.patient.deleteMany({ where: { id: { in: [patientId, reportPatientId] } } });
  await db.user.deleteMany({ where: { id: { in: [adminId, patientUserId] } } });
  await db.$disconnect();
});
it('persists patient feedback and returns it to staff with patient identity', async () => {
  const response = await request(app)
    .post('/api/v1/feedback')
    .auth(token(patientUserId), { type: 'bearer' })
    .set('X-Patient-Id', patientId)
    .send({ rating: 5, comment: '  Good care  ' });
  expect(response.status).toBe(201);
  const report = await request(app)
    .get('/api/v1/admin/feedback')
    .query({ search: prefix, sentiment: 'satisfied' })
    .auth(token(adminId), { type: 'bearer' });
  expect(report.status).toBe(200);
  expect(report.body.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: response.body.data.id,
        rating: 5,
        comment: 'Good care',
        patient: expect.objectContaining({ code: prefix }),
      }),
    ]),
  );
});
it('rejects invalid scores and access to another patient profile', async () => {
  const before = await db.satisfactionFeedback.count({ where: { patientId } });
  expect(
    (
      await request(app)
        .post('/api/v1/feedback')
        .auth(token(patientUserId), { type: 'bearer' })
        .set('X-Patient-Id', patientId)
        .send({ rating: 6 })
    ).status,
  ).toBe(422);
  expect(
    (
      await request(app)
        .post('/api/v1/feedback')
        .auth(token(patientUserId), { type: 'bearer' })
        .set('X-Patient-Id', reportPatientId)
        .send({ rating: 5 })
    ).status,
  ).toBe(403);
  expect(await db.satisfactionFeedback.count({ where: { patientId } })).toBe(before);
});
it('filters Vietnam calendar days before pagination and computes all sentiment totals', async () => {
  const report = await request(app)
    .get('/api/v1/admin/feedback')
    .query({ search: prefix + '-dates', from: '2026-11-14', to: '2026-11-14', limit: 1 })
    .auth(token(adminId), { type: 'bearer' });
  expect(report.status).toBe(200);
  expect(report.body.data).toHaveLength(1);
  expect(report.body.meta.total).toBe(2);
  expect(report.body.summary).toEqual({ satisfied: 1, neutral: 1, unsatisfied: 0 });
  const neutral = await request(app)
    .get('/api/v1/admin/feedback')
    .query({
      search: prefix + '-dates',
      from: '2026-11-14',
      to: '2026-11-14',
      sentiment: 'neutral',
    })
    .auth(token(adminId), { type: 'bearer' });
  expect(neutral.body.meta.total).toBe(1);
  expect(neutral.body.data[0].rating).toBe(3);
  expect(neutral.body.summary).toEqual({ satisfied: 1, neutral: 1, unsatisfied: 0 });
});
