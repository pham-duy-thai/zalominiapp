import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, transaction } from '../../config/database';
import { endpoint, paging, paged, id } from '../../utils/http';
import { audit, staff } from '../../utils/access';
import { found } from '../../utils/errors';
export const adminRoutes = Router();
export const queueFilter = z.object({ date: z.iso.date(), room: z.string().min(1).max(40) });
endpoint(
  adminRoutes,
  'get',
  '/queue',
  'Staff queue by room and day',
  staff,
  async (r) => {
    const p = paging(r.query);
    const q = queueFilter.parse(r.query);
    const where = { counter: { date: new Date(`${q.date}T00:00:00Z`), room: q.room } };
    const [data, total] = await db.$transaction([
      db.queueTicket.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: { number: 'asc' },
        include: { appointment: { select: { patient: { select: { fullName: true } } } } },
      }),
      db.queueTicket.count({ where }),
    ]);
    return paged(data, total, p);
  },
  undefined,
  200,
  '/admin',
);
endpoint(
  adminRoutes,
  'get',
  '/schedules',
  'Staff schedule list',
  staff,
  async (r) => {
    const p = paging(r.query);
    const where = p.search ? { doctor: { fullName: { contains: p.search } } } : {};
    const [data, total] = await db.$transaction([
      db.doctorSchedule.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
        include: { doctor: { select: { fullName: true } } },
      }),
      db.doctorSchedule.count({ where }),
    ]);
    return paged(data, total, p);
  },
  undefined,
  200,
  '/admin',
);
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/admin');
route(adminRoutes, 'get', '/appointments', 'Staff appointment list', staff, async (r) => {
  const p = paging(r.query);
  const where = p.search ? { patient: { fullName: { contains: p.search } } } : {};
  const [data, total] = await db.$transaction([
    db.appointment.findMany({
      where,
      skip: p.skip,
      take: p.limit,
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      include: {
        patient: { select: { fullName: true, code: true } },
        schedule: { include: { doctor: { select: { fullName: true } } } },
      },
    }),
    db.appointment.count({ where }),
  ]);
  return paged(data, total, p);
});
route(adminRoutes, 'get', '/records', 'Staff medical record list', staff, async (r, a) => {
  const p = paging(r.query);
  const where = p.search ? { patient: { fullName: { contains: p.search } } } : {};
  const [data, total] = await db.$transaction([
    db.medicalRecord.findMany({
      where,
      skip: p.skip,
      take: p.limit,
      orderBy: [{ visitedAt: 'desc' }, { id: 'asc' }],
      include: { patient: { select: { fullName: true, code: true } } },
    }),
    db.medicalRecord.count({ where }),
  ]);
  await audit(db, a, 'ADMIN_RECORD_LIST', a.id);
  return paged(data, total, p);
});
route(adminRoutes, 'get', '/results', 'Staff laboratory result list', staff, async (r, a) => {
  const p = paging(r.query);
  const where = p.search ? { record: { patient: { fullName: { contains: p.search } } } } : {};
  const [data, total] = await db.$transaction([
    db.labResult.findMany({
      where,
      skip: p.skip,
      take: p.limit,
      orderBy: { id: 'asc' },
      include: {
        labTest: true,
        record: { select: { patient: { select: { fullName: true, code: true } } } },
      },
    }),
    db.labResult.count({ where }),
  ]);
  await audit(db, a, 'ADMIN_RESULT_LIST', a.id);
  return paged(data, total, p);
});
route(adminRoutes, 'get', '/invoices', 'Staff invoice list', staff, async (r, a) => {
  const p = paging(r.query);
  const where = p.search
    ? { OR: [{ code: { contains: p.search } }, { patient: { fullName: { contains: p.search } } }] }
    : {};
  const [data, total] = await db.$transaction([
    db.invoice.findMany({
      where,
      skip: p.skip,
      take: p.limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: { patient: { select: { fullName: true, code: true } } },
    }),
    db.invoice.count({ where }),
  ]);
  await audit(db, a, 'ADMIN_INVOICE_LIST', a.id);
  return paged(data, total, p);
});
route(adminRoutes, 'get', '/overview', 'Mini App administration overview', staff, async () => {
  const [patients, pending, appointments, unpaid, feedback] = await db.$transaction([
    db.patient.count({ where: { active: true } }),
    db.appointment.count({ where: { status: 'PENDING' } }),
    db.appointment.count(),
    db.invoice.count({ where: { status: 'UNPAID' } }),
    db.satisfactionFeedback.count(),
  ]);
  return { patients, pending, appointments, unpaid, feedback };
});
export const feedbackFilter = z
  .object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    sentiment: z.enum(['satisfied', 'neutral', 'unsatisfied']).optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, 'Invalid date range');
route(adminRoutes, 'get', '/feedback', 'Satisfaction report', staff, async (r, actor) => {
  const p = paging(r.query);
  const filter = feedbackFilter.parse(r.query);
  const base: Prisma.SatisfactionFeedbackWhereInput = {
    ...(p.search ? { patient: { fullName: { contains: p.search } } } : {}),
    createdAt: {
      ...(filter.from ? { gte: new Date(`${filter.from}T00:00:00+07:00`) } : {}),
      ...(filter.to
        ? { lt: new Date(new Date(`${filter.to}T00:00:00+07:00`).getTime() + 86400000) }
        : {}),
    },
  };
  const where = {
    ...base,
    ...(filter.sentiment
      ? {
          rating:
            filter.sentiment === 'satisfied'
              ? { gte: 4 }
              : filter.sentiment === 'unsatisfied'
                ? { lte: 2 }
                : 3,
        }
      : {}),
  };
  const [data, total, satisfied, neutral, unsatisfied] = await db.$transaction([
    db.satisfactionFeedback.findMany({
      where,
      skip: p.skip,
      take: p.limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: { patient: { select: { fullName: true, code: true } } },
    }),
    db.satisfactionFeedback.count({ where }),
    db.satisfactionFeedback.count({ where: { ...base, rating: { gte: 4 } } }),
    db.satisfactionFeedback.count({ where: { ...base, rating: 3 } }),
    db.satisfactionFeedback.count({ where: { ...base, rating: { lte: 2 } } }),
  ]);
  await audit(db, actor, 'SATISFACTION_REPORT_READ', 'report');
  return { ...paged(data, total, p), summary: { satisfied, neutral, unsatisfied } };
});
route(
  adminRoutes,
  'get',
  '/notifications',
  'List notifications for administration',
  staff,
  async (r) => {
    const p = paging(r.query);
    const where = p.search ? { title: { contains: p.search } } : {};
    const [data, total] = await db.$transaction([
      db.notification.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: { user: { select: { email: true } } },
      }),
      db.notification.count({ where }),
    ]);
    return paged(data, total, p);
  },
);
route(
  adminRoutes,
  'post',
  '/notifications',
  'Send in-app notification to a patient',
  staff,
  async (r, a) =>
    transaction(async (tx) => {
      const patient = found(
        await tx.patient.findFirst({ where: { id: r.body.patientId, active: true } }),
      );
      const users = await tx.user.findMany({
        where: {
          active: true,
          OR: [
            { patient: { id: patient.id } },
            { patientLinks: { some: { patientId: patient.id, revokedAt: null } } },
          ],
        },
        select: { id: true },
      });
      await tx.notification.createMany({
        data: users.map((u) => ({ userId: u.id, title: r.body.title, body: r.body.body })),
      });
      await audit(tx, a, 'ADMIN_NOTIFICATION_SEND', patient.id);
      return { recipients: users.length };
    }),
  z
    .object({
      patientId: id,
      title: z.string().trim().min(1).max(120),
      body: z.string().trim().min(1).max(500),
    })
    .strict(),
  201,
);
