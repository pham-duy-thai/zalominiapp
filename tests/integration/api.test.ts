import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { db } from '../../src/config/database';
import { createApp } from '../../src/app';
const app = createApp(),
  prefix = `IT-${randomUUID().slice(0, 8)}`,
  password = 'Integration-Only-Password-2026';
const actors = ['ADMIN', 'STAFF', 'DOCTOR', 'PATIENT', 'PATIENT', 'DOCTOR'] as const;
const userIds = actors.map(() => randomUUID()),
  patientIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const specialtyId = randomUUID(),
  doctorId = randomUUID(),
  otherDoctorId = randomUUID(),
  scheduleId = randomUUID(),
  todayScheduleId = randomUUID();
const recordId = randomUUID(),
  unpublishedRecordId = randomUUID(),
  labTestId = randomUUID(),
  publishedLabId = randomUUID(),
  hiddenLabId = randomUUID();
const invoiceId = randomUUID();
let tokens: string[] = [];
let slot: Date;
let todayAppointmentIds: string[] = [];
let bookedId: string;
const api = (method: 'get' | 'post' | 'patch' | 'delete', path: string, actor = 3) =>
  request(app)[method](`/api/v1${path}`).auth(tokens[actor], { type: 'bearer' });
beforeAll(async () => {
  if (process.env.RUN_INTEGRATION !== 'true') throw new Error('Use npm run test:integration');
  const hash = await bcrypt.hash(password, 12);
  const start = new Date(Date.now() + 3 * 86400000);
  start.setUTCHours(2, 0, 0, 0);
  slot = start;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const visit = new Date();
  await db.$transaction(async (tx) => {
    for (let i = 0; i < actors.length; i++)
      await tx.user.create({
        data: {
          id: userIds[i],
          email: `${prefix}-${i}@demo.invalid`,
          passwordHash: hash,
          role: actors[i],
        },
      });
    for (let i = 0; i < 4; i++)
      await tx.patient.create({
        data: {
          id: patientIds[i],
          code: `${prefix}-P${i}`,
          fullName: `Integration synthetic ${i}`,
          dateOfBirth: new Date('2000-01-01'),
          gender: 'OTHER',
          ...(i < 2 ? { userId: userIds[i + 3] } : {}),
        },
      });
    await tx.specialty.create({ data: { id: specialtyId, name: `${prefix}-Specialty` } });
    await tx.doctor.create({
      data: { id: doctorId, userId: userIds[2], specialtyId, fullName: `${prefix}-Doctor` },
    });
    await tx.doctor.create({
      data: {
        id: otherDoctorId,
        userId: userIds[5],
        specialtyId,
        fullName: `${prefix}-OtherDoctor`,
      },
    });
    await tx.doctorSchedule.create({
      data: {
        id: scheduleId,
        doctorId,
        startsAt: start,
        endsAt: new Date(start.getTime() + 2 * 3600000),
        slotMinutes: 30,
        capacity: 1,
        room: prefix,
      },
    });
    await tx.doctorSchedule.create({
      data: {
        id: todayScheduleId,
        doctorId,
        startsAt: today,
        endsAt: new Date(today.getTime() + 23 * 3600000),
        slotMinutes: 30,
        capacity: 10,
        room: prefix,
      },
    });
    for (let i = 0; i < 4; i++) {
      const a = await tx.appointment.create({
        data: {
          patientId: patientIds[i],
          scheduleId: todayScheduleId,
          startsAt: visit,
          status: 'CONFIRMED',
        },
      });
      todayAppointmentIds.push(a.id);
    }
    await tx.medicalRecord.create({
      data: {
        id: recordId,
        patientId: patientIds[0],
        doctorId,
        appointmentId: todayAppointmentIds[0],
        diagnosis: 'Synthetic only',
        treatment: 'Synthetic only',
        published: true,
      },
    });
    await tx.medicalRecord.create({
      data: {
        id: unpublishedRecordId,
        patientId: patientIds[0],
        doctorId,
        diagnosis: 'Hidden',
        treatment: 'Hidden',
        published: false,
      },
    });
    await tx.labTest.create({ data: { id: labTestId, code: prefix, name: 'Synthetic test' } });
    await tx.labResult.createMany({
      data: [
        { id: publishedLabId, recordId, labTestId, value: '1', publishedAt: visit },
        { id: hiddenLabId, recordId, labTestId, value: 'Hidden', publishedAt: null },
      ],
    });
    await tx.invoice.create({
      data: {
        id: invoiceId,
        patientId: patientIds[0],
        code: prefix,
        total: '0.30',
        items: { create: { description: 'Synthetic only', quantity: 3, unitPrice: '0.10' } },
      },
    });
  });
  for (let i = 0; i < actors.length; i++) {
    const r = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: `${prefix}-${i}@demo.invalid`, password });
    expect(r.status).toBe(200);
    tokens[i] = r.body.data.accessToken;
  }
});
afterAll(async () => {
  // Only remove this run's synthetic fixtures; never reset an entire database.
  await db.$transaction(async (tx) => {
    await tx.auditLog.deleteMany({ where: { userId: { in: userIds } } });
    await tx.notification.deleteMany({ where: { userId: { in: userIds } } });
    await tx.refreshSession.deleteMany({ where: { userId: { in: userIds } } });
    await tx.payment.deleteMany({ where: { invoice: { patientId: { in: patientIds } } } });
    await tx.invoiceItem.deleteMany({ where: { invoice: { patientId: { in: patientIds } } } });
    await tx.invoice.deleteMany({ where: { patientId: { in: patientIds } } });
    await tx.labResult.deleteMany({ where: { labTestId } });
    await tx.labTest.deleteMany({ where: { id: labTestId } });
    await tx.medicalRecord.deleteMany({ where: { doctorId } });
    await tx.queueTicket.deleteMany({ where: { appointment: { schedule: { doctorId } } } });
    await tx.queueCounter.deleteMany({ where: { room: prefix } });
    await tx.appointment.deleteMany({ where: { schedule: { doctorId } } });
    await tx.doctorSchedule.deleteMany({ where: { doctorId } });
    await tx.doctor.deleteMany({ where: { id: { in: [doctorId, otherDoctorId] } } });
    await tx.specialty.deleteMany({ where: { id: specialtyId } });
    await tx.patient.deleteMany({ where: { code: { startsWith: prefix } } });
    await tx.user.deleteMany({ where: { id: { in: userIds } } });
  });
  await db.$disconnect();
});
describe.sequential('SQL Server API integration', () => {
  it('login fails with wrong password, account payload has no hash', async () => {
    expect(
      (
        await request(app)
          .post('/api/v1/auth/login')
          .send({ email: `${prefix}-3@demo.invalid`, password: 'wrong' })
      ).status,
    ).toBe(401);
    const r = await api('get', '/auth/me');
    expect(r.status).toBe(200);
    expect(r.body.data.passwordHash).toBeUndefined();
  });
  it('RBAC rejects patient administration', async () => {
    expect(
      (
        await api('post', '/users').send({
          email: 'forbidden@demo.invalid',
          password,
          role: 'ADMIN',
        })
      ).status,
    ).toBe(403);
    expect((await api('get', '/users')).status).toBe(403);
  });
  it('CRUD validates and soft deletes; multiple unlinked patients are allowed', async () => {
    expect((await api('post', '/patients', 1).send({})).status).toBe(422);
    const r = await api('post', '/patients', 1).send({
      code: `${prefix}-CRUD`,
      fullName: 'Synthetic CRUD',
      dateOfBirth: '2001-01-01',
      gender: 'OTHER',
    });
    expect(r.status).toBe(201);
    const id = r.body.data.id;
    expect(
      (await api('patch', `/patients/${id}`, 1).send({ fullName: 'Updated synthetic' })).status,
    ).toBe(200);
    expect((await api('delete', `/patients/${id}`, 1)).status).toBe(200);
    expect((await api('get', `/patients/${id}`, 1)).status).toBe(404);
  });
  it('patient cannot read or edit another profile', async () => {
    expect((await api('get', `/patients/${patientIds[1]}`)).status).toBe(404);
    expect(
      (await api('patch', `/patients/${patientIds[1]}`).send({ fullName: 'Forbidden' })).status,
    ).toBe(404);
    expect((await api('patch', '/patients/me').send({ userId: userIds[4] })).status).toBe(422);
  });
  it('valid booking checks specialty, boundaries and creates notification', async () => {
    const base = {
      patientId: patientIds[0],
      scheduleId,
      specialtyId,
      startsAt: slot.toISOString(),
    };
    expect(
      (await api('post', '/appointments').send({ ...base, specialtyId: randomUUID() })).status,
    ).toBe(404);
    expect(
      (
        await api('post', '/appointments').send({
          ...base,
          startsAt: new Date(slot.getTime() + 60000).toISOString(),
        })
      ).status,
    ).toBe(422);
    const r = await api('post', '/appointments').send(base);
    expect(r.status).toBe(201);
    bookedId = r.body.data.id;
    expect(
      await db.notification.count({ where: { userId: userIds[3], title: 'Appointment created' } }),
    ).toBeGreaterThan(0);
  });
  it('full slot rejected; cancellation frees capacity', async () => {
    const payload = {
      patientId: patientIds[1],
      scheduleId,
      specialtyId,
      startsAt: slot.toISOString(),
    };
    expect((await api('post', '/appointments', 4).send(payload)).status).toBe(409);
    expect((await api('post', `/appointments/${bookedId}/cancel`, 4)).status).toBe(404);
    expect((await api('post', `/appointments/${bookedId}/cancel`)).status).toBe(200);
    expect((await api('post', `/appointments/${bookedId}/cancel`)).status).toBe(409);
  });
  it('two requests for last slot yield one success and one conflict', async () => {
    const responses = await Promise.all(
      [3, 4].map((actor, i) =>
        api('post', '/appointments', actor).send({
          patientId: patientIds[i],
          scheduleId,
          specialtyId,
          startsAt: slot.toISOString(),
        }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      await db.appointment.count({
        where: { scheduleId, startsAt: slot, status: { not: 'CANCELLED' } },
      }),
    ).toBe(1);
  });
  it('capacity two accepts exactly two concurrent appointments', async () => {
    const startsAt = new Date(slot.getTime() + 30 * 60000);
    await db.doctorSchedule.update({ where: { id: scheduleId }, data: { capacity: 2 } });
    const responses = await Promise.all(
      [0, 1, 2].map((i) =>
        api('post', '/appointments', 1).send({
          patientId: patientIds[i],
          scheduleId,
          specialtyId,
          startsAt: startsAt.toISOString(),
        }),
      ),
    );
    expect(responses.filter((r) => r.status === 201)).toHaveLength(2);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(1);
  });
  it('concurrent queue numbering is unique and reissue idempotent', async () => {
    const responses = await Promise.all(
      todayAppointmentIds.map((appointmentId) => api('post', '/queue', 1).send({ appointmentId })),
    );
    expect(responses.every((r) => r.status === 201)).toBe(true);
    expect(new Set(responses.map((r) => r.body.data.number)).size).toBe(4);
    const again = await api('post', '/queue', 1).send({ appointmentId: todayAppointmentIds[0] });
    expect(again.body.data.id).toBe(responses[0].body.data.id);
    expect(
      (await api('patch', `/queue/${again.body.data.id}/status`, 1).send({ status: 'COMPLETED' }))
        .status,
    ).toBe(409);
  });
  it('concurrent booking for the same patient is not duplicated even with spare capacity', async () => {
    const startsAt = new Date(slot.getTime() + 60 * 60000);
    const payload = {
      patientId: patientIds[0],
      scheduleId,
      specialtyId,
      startsAt: startsAt.toISOString(),
    };
    const responses = await Promise.all([
      api('post', '/appointments').send(payload),
      api('post', '/appointments').send(payload),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      await db.appointment.count({
        where: { patientId: patientIds[0], scheduleId, startsAt, status: { not: 'CANCELLED' } },
      }),
    ).toBe(1);
  });
  it('doctors can only access their assigned patients and clinical records', async () => {
    expect((await api('get', `/patients/${patientIds[0]}`, 2)).status).toBe(200);
    expect((await api('get', `/medical-records/${recordId}`, 2)).status).toBe(200);
    expect((await api('get', `/patients/${patientIds[0]}`, 5)).status).toBe(404);
    expect((await api('get', `/medical-records/${recordId}`, 5)).status).toBe(404);
    expect((await api('post', `/medical-records/${recordId}/publish`, 5)).status).toBe(404);
    expect((await api('get', `/invoices/${invoiceId}`, 2)).status).toBe(403);
  });
  it('appointment views filter before pagination and retain ownership restrictions', async () => {
    const upcoming = await api('get', '/appointments?view=upcoming&limit=1&order=asc');
    expect(upcoming.status).toBe(200);
    expect(upcoming.body.data).toHaveLength(1);
    expect(upcoming.body.data[0].patientId).toBe(patientIds[0]);
    expect(new Date(upcoming.body.data[0].startsAt).getTime()).toBeGreaterThan(Date.now());
    expect(['PENDING', 'CONFIRMED']).toContain(upcoming.body.data[0].status);
    const cancelled = await api('get', '/appointments?view=cancelled');
    expect(cancelled.body.data.map((a: { id: string }) => a.id)).toContain(bookedId);
    expect(
      cancelled.body.data.every(
        (a: { patientId: string; status: string }) =>
          a.patientId === patientIds[0] && a.status === 'CANCELLED',
      ),
    ).toBe(true);
    const other = await api('get', '/appointments?view=cancelled', 4);
    expect(other.body.data.map((a: { id: string }) => a.id)).not.toContain(bookedId);
    const history = await api('get', '/appointments?view=history');
    expect(history.body.data.some((a: { id: string }) => a.id === todayAppointmentIds[0])).toBe(
      true,
    );
    expect((await api('get', '/appointments?view=unknown')).status).toBe(422);
    const invalid = new URLSearchParams({
      from: '2030-01-02T00:00:00Z',
      to: '2030-01-01T00:00:00Z',
    });
    expect((await api('get', `/appointments?${invalid}`)).status).toBe(422);
  });
  it('notifications can only be marked read by their owner', async () => {
    const notification = await db.notification.findFirstOrThrow({ where: { userId: userIds[3] } });
    expect((await api('patch', `/notifications/${notification.id}/read`, 4)).status).toBe(404);
    const read = await api('patch', `/notifications/${notification.id}/read`);
    expect(read.status).toBe(200);
    expect(read.body.data.readAt).toBeTruthy();
    const repeated = await api('patch', `/notifications/${notification.id}/read`);
    expect(repeated.body.data.readAt).toBe(read.body.data.readAt);
  });
  it('queue listing hides other patients tickets', async () => {
    const ticket = await db.queueTicket.findUniqueOrThrow({
      where: { appointmentId: todayAppointmentIds[0] },
      include: { counter: true },
    });
    const query = `/queue?date=${ticket.counter.date.toISOString().slice(0, 10)}&room=${prefix}`;
    const own = await api('get', query);
    expect(own.status).toBe(200);
    expect(own.body.data.tickets.map((t: { appointmentId: string }) => t.appointmentId)).toEqual([
      todayAppointmentIds[0],
    ]);
    expect(own.body.data.waiting).toBe(4);
    expect(
      (await api('post', '/queue').send({ appointmentId: todayAppointmentIds[0] })).status,
    ).toBe(403);
  });
  it('medical and lab ownership and publication enforced in queries', async () => {
    expect((await api('get', `/medical-records/${recordId}`, 4)).status).toBe(404);
    expect((await api('get', `/medical-records/${unpublishedRecordId}`)).status).toBe(404);
    expect((await api('get', `/lab-results/${hiddenLabId}`)).status).toBe(404);
    expect((await api('get', `/lab-results/${publishedLabId}`, 4)).status).toBe(404);
    const r = await api('get', `/lab-results?recordId=${recordId}`);
    expect(r.body.data.map((x: { id: string }) => x.id)).toEqual([publishedLabId]);
  });
  it('invoice is private and missing idempotency key rejected', async () => {
    expect((await api('get', `/invoices/${invoiceId}`, 4)).status).toBe(404);
    expect((await api('post', '/payments/mock').send({ invoiceId })).status).toBe(422);
  });
  it('parallel audited patient lists remain available without transient invoice conflicts', async () => {
    for (let round = 0; round < 4; round++) {
      const responses = await Promise.all(
        ['/patients/me', '/medical-records', '/lab-results', '/invoices', '/notifications'].map(
          (path) => api('get', path),
        ),
      );
      expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200, 200]);
    }
  });
  it('concurrent same payment key creates one transaction', async () => {
    const key = `${prefix}-payment`;
    const r = await Promise.all(
      [1, 2].map(() =>
        api('post', '/payments/mock').set('Idempotency-Key', key).send({ invoiceId }),
      ),
    );
    expect(r.map((x) => x.status)).toEqual([200, 200]);
    expect(r[0].body.data.id).toBe(r[1].body.data.id);
    expect(r[0].body.data.amount).toBe('0.3');
    expect(await db.payment.count({ where: { invoiceId } })).toBe(1);
    expect(
      (
        await api('post', '/payments/mock')
          .set('Idempotency-Key', `${prefix}-other`)
          .send({ invoiceId })
      ).status,
    ).toBe(409);
  });
  it('different concurrent payment keys cannot pay an invoice twice', async () => {
    const invoice = await db.invoice.create({
      data: {
        patientId: patientIds[0],
        code: `${prefix}-pay-race`,
        total: '100.00',
        items: { create: { description: 'Synthetic race', quantity: 1, unitPrice: '100.00' } },
      },
    });
    const responses = await Promise.all(
      [1, 2].map((i) =>
        api('post', '/payments/mock')
          .set('Idempotency-Key', `${prefix}-race-${i}`)
          .send({ invoiceId: invoice.id }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.payment.count({ where: { invoiceId: invoice.id, status: 'SUCCEEDED' } })).toBe(
      1,
    );
    const after = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(after.status).toBe('PAID');
    expect(
      (
        await api('post', '/payments/mock')
          .set('Idempotency-Key', `${prefix}-payment`)
          .send({ invoiceId: invoice.id })
      ).body.meta.code,
    ).toBe('IDEMPOTENCY_CONFLICT');
  });
  it('invoice API computes exact totals and rejects inconsistent stored totals', async () => {
    const created = await api('post', '/invoices', 1).send({
      patientId: patientIds[0],
      items: [
        { description: `${prefix}-decimal`, quantity: 3, unitPrice: '0.10' },
        { description: 'Synthetic extra', quantity: 1, unitPrice: '0.20' },
      ],
    });
    expect(created.status).toBe(201);
    expect(created.body.data.total).toBe('0.5');
    // Tag the code for fixture cleanup; intentionally corrupt only this test invoice.
    await db.invoice.update({
      where: { id: created.body.data.id },
      data: { code: `${prefix}-mismatch`, total: '9.99' },
    });
    const payment = await api('post', '/payments/mock')
      .set('Idempotency-Key', `${prefix}-mismatch`)
      .send({ invoiceId: created.body.data.id });
    expect(payment.status).toBe(409);
    expect(payment.body.meta.code).toBe('TOTAL_MISMATCH');
    expect(await db.payment.count({ where: { invoiceId: created.body.data.id } })).toBe(0);
  });
  it('refresh rotates and replay revokes sessions', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: `${prefix}-4@demo.invalid`, password });
    const old = login.body.data.refreshToken;
    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: old });
    expect(rotated.status).toBe(200);
    expect(
      (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: old })).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/v1/auth/me')
          .auth(rotated.body.data.accessToken, { type: 'bearer' })
      ).status,
    ).toBe(401);
  });
  it('expired refresh rejected', async () => {
    const token = jwt.sign({ version: 0 }, process.env.JWT_REFRESH_SECRET!, {
      subject: userIds[3],
      expiresIn: -1,
      issuer: 'hospital-api',
      audience: 'hospital-client',
    });
    expect(
      (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: token })).status,
    ).toBe(401);
  });
  it('password change revokes existing access and refresh tokens', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: `${prefix}-2@demo.invalid`, password });
    expect(login.status).toBe(200);
    const newPassword = 'Changed-Integration-Password-2026';
    expect(
      (
        await api('post', '/auth/change-password', 2).send({
          currentPassword: password,
          newPassword,
        })
      ).status,
    ).toBe(200);
    expect((await api('get', '/auth/me', 2)).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/auth/refresh')
          .send({ refreshToken: login.body.data.refreshToken })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/auth/login')
          .send({ email: `${prefix}-2@demo.invalid`, password })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/auth/login')
          .send({ email: `${prefix}-2@demo.invalid`, password: newPassword })
      ).status,
    ).toBe(200);
  });
  it('logout revokes access and password change requires current password', async () => {
    expect(
      (
        await api('post', '/auth/change-password').send({
          currentPassword: 'wrong',
          newPassword: 'New-Integration-Password',
        })
      ).status,
    ).toBe(401);
    expect((await api('post', '/auth/logout')).status).toBe(200);
    expect((await api('get', '/auth/me')).status).toBe(401);
  });
});
