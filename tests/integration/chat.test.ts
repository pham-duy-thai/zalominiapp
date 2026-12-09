import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app';
import { db } from '../../src/config/database';
import { vietnamDay } from '../../src/modules/chat/chat-intent';

const app = createApp();
const key = randomUUID();
const user = randomUUID();
const patient = randomUUID();
const other = randomUUID();
const specialty = randomUUID();
const doctor = randomUUID();
const schedule = randomUUID();
const name = `Chat ${randomUUID().slice(0, 8)}`;
const day = vietnamDay(new Date(Date.now() + 86400000));
const start = new Date(`${day}T14:00:00+07:00`);
const end = new Date(`${day}T15:00:00+07:00`);
const token = () =>
  jwt.sign({ version: 0 }, process.env.JWT_ACCESS_SECRET!, {
    subject: user,
    issuer: 'hospital-api',
    audience: 'hospital-client',
    expiresIn: '10m',
  });
const get = () => request(app).get('/api/v1/chat').set('X-Chat-Key', key);
const post = () => request(app).post('/api/v1/chat').set('X-Chat-Key', key);
const acting = (call: ReturnType<typeof post>) =>
  call.auth(token(), { type: 'bearer' }).set('X-Patient-Id', patient);

beforeAll(async () => {
  await db.user.create({ data: { id: user, role: 'PATIENT' } });
  await db.patient.createMany({
    data: [patient, other].map((id) => ({
      id,
      code: id,
      fullName: id === patient ? 'Bệnh nhân kiểm thử' : 'Hồ sơ khác',
      gender: 'OTHER',
      dateOfBirth: new Date('1980-01-01'),
    })),
  });
  await db.patientLink.create({ data: { userId: user, patientId: patient, relationship: 'SELF' } });
  await db.specialty.create({ data: { id: specialty, name } });
  await db.doctor.create({
    data: { id: doctor, specialtyId: specialty, fullName: 'Bác sĩ kiểm thử' },
  });
  await db.doctorSchedule.create({
    data: {
      id: schedule,
      doctorId: doctor,
      startsAt: start,
      endsAt: end,
      room: '01',
      slotMinutes: 30,
      capacity: 1,
    },
  });
});
afterAll(async () => {
  await db.chatSession.deleteMany({
    where: { id: createHash('sha256').update(key).digest('hex') },
  });
  await db.notification.deleteMany({ where: { userId: user } });
  await db.auditLog.deleteMany({ where: { userId: user } });
  await db.appointment.deleteMany({ where: { scheduleId: schedule } });
  await db.doctorSchedule.deleteMany({ where: { id: schedule } });
  await db.doctor.deleteMany({ where: { id: doctor } });
  await db.specialty.deleteMany({ where: { id: specialty } });
  await db.patientLink.deleteMany({ where: { userId: user } });
  await db.patient.deleteMany({ where: { id: { in: [patient, other] } } });
  await db.user.deleteMany({ where: { id: user } });
  await db.$disconnect();
});

it('claims a guest draft, confirms once and restores the SQL history, then reschedules atomically', async () => {
  const dayChoice = await post()
    .send({ requestId: randomUUID(), revision: 0, text: `Đặt lịch ${name} ngày mai buổi chiều` })
    .expect(200);
  const selected = await post()
    .send({
      requestId: randomUUID(),
      revision: 1,
      actionId: dayChoice.body.data.reply.cards[0].actions[0].id,
    })
    .expect(200);
  expect(selected.body.data.reply.state).toBe('WAITING_FOR_PROFILE');
  await acting(get()).expect(200);
  const resumed = await acting(post())
    .send({ requestId: randomUUID(), revision: 2, text: 'Tiếp tục' })
    .expect(200);
  expect(await db.appointment.count({ where: { patientId: patient } })).toBe(0);
  const actionId = resumed.body.data.reply.actions[0].id;
  const payload = { requestId: randomUUID(), revision: 3, actionId };
  const [first, second] = await Promise.all([
    acting(post()).send(payload).expect(200),
    acting(post()).send(payload).expect(200),
  ]);
  expect(first.body.data).toEqual(second.body.data);
  const stored = await db.appointment.findFirstOrThrow({ where: { patientId: patient } });
  expect(stored.startsAt).toEqual(start);
  expect(await db.appointment.count({ where: { patientId: patient } })).toBe(1);
  await get().expect(404);
  await get().auth(token(), { type: 'bearer' }).set('X-Patient-Id', other).expect(403);
  const history = await acting(get()).expect(200);
  expect(history.body.data.history.at(-1).reply.cards[0].detail).toContain(stored.id);

  const proposed = await acting(post())
    .send({ requestId: randomUUID(), revision: 4, text: 'Đổi lịch khám ngày mai buổi chiều' })
    .expect(200);
  const choose = await acting(post())
    .send({
      requestId: randomUUID(),
      revision: 5,
      actionId: proposed.body.data.reply.cards[0].actions[0].id,
    })
    .expect(200);
  const review = await acting(post())
    .send({
      requestId: randomUUID(),
      revision: 6,
      actionId: choose.body.data.reply.cards[0].actions[0].id,
    })
    .expect(200);
  await acting(post())
    .send({ requestId: randomUUID(), revision: 7, actionId: review.body.data.reply.actions[0].id })
    .expect(200);
  const updated = await db.appointment.findUniqueOrThrow({ where: { id: stored.id } });
  expect(updated.startsAt.getTime()).toBe(start.getTime() + 30 * 60000);
  expect(await db.appointment.count({ where: { patientId: patient } })).toBe(1);
});
