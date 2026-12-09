import { Prisma } from '@prisma/client';
import { db, transaction } from '../../config/database';
import { Actor, permit, audit } from '../../utils/access';
import { found, assert } from '../../utils/errors';
import { paging, paged } from '../../utils/http';
import { z } from 'zod';
export async function list(query: unknown) {
  const p = paging(query);
  const filters = z.object({ specialtyId: z.uuid().optional() }).parse(query);
  const where: Prisma.DoctorWhereInput = {
    active: true,
    specialty: { active: true },
    ...filters,
    ...(p.search ? { fullName: { contains: p.search } } : {}),
  };
  const [data, total] = await db.$transaction([
    db.doctor.findMany({
      where,
      include: { specialty: true },
      skip: p.skip,
      take: p.limit,
      orderBy: { fullName: 'asc' },
    }),
    db.doctor.count({ where }),
  ]);
  return paged(data, total, p);
}
export async function detail(id: string) {
  return found(
    await db.doctor.findFirst({ where: { id, active: true }, include: { specialty: true } }),
  );
}
export async function save(
  actor: Actor,
  input: {
    fullName: string;
    specialtyId: string;
    biography?: string;
    userId?: string;
    active?: boolean;
  },
  id?: string,
) {
  permit(actor, ['ADMIN']);
  return transaction(async (tx) => {
    found(await tx.specialty.findFirst({ where: { id: input.specialtyId, active: true } }));
    if (input.userId) {
      const user = await tx.user.findUnique({ where: { id: input.userId } });
      assert(
        user?.role === 'DOCTOR' && user.active,
        422,
        'INVALID_USER',
        'Doctor account required',
      );
    }
    const data = id
      ? await tx.doctor.update({ where: { id }, data: input })
      : await tx.doctor.create({ data: input });
    await audit(tx, actor, id ? 'DOCTOR_UPDATE' : 'DOCTOR_CREATE', data.id);
    return data;
  });
}
export async function deactivate(actor: Actor, id: string) {
  permit(actor, ['ADMIN']);
  return transaction(async (tx) => {
    await tx.doctor.update({ where: { id }, data: { active: false } });
    await audit(tx, actor, 'DOCTOR_DEACTIVATE', id);
    return null;
  });
}
export async function schedules(doctorId: string, from: Date, to: Date) {
  assert(
    to > from && to.getTime() - from.getTime() <= 32 * 86400000,
    422,
    'INVALID_RANGE',
    'Date range must be at most 32 days',
  );
  await detail(doctorId);
  return db.doctorSchedule.findMany({
    where: { doctorId, active: true, startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: 'asc' },
  });
}
export async function slots(scheduleId: string) {
  const s = found(
    await db.doctorSchedule.findFirst({
      where: {
        id: scheduleId,
        active: true,
        doctor: { active: true, specialty: { active: true } },
      },
    }),
  );
  const appointments = await db.appointment.groupBy({
    by: ['startsAt'],
    where: { scheduleId, status: { not: 'CANCELLED' } },
    _count: true,
  });
  const counts = new Map(appointments.map((a) => [a.startsAt.getTime(), a._count]));
  const data = [];
  for (
    let t = s.startsAt.getTime();
    t + s.slotMinutes * 60000 <= s.endsAt.getTime();
    t += s.slotMinutes * 60000
  ) {
    if (t > Date.now())
      data.push({
        startsAt: new Date(t).toISOString(),
        remaining: Math.max(0, s.capacity - (counts.get(t) ?? 0)),
      });
  }
  return data;
}
export async function saveSchedule(
  actor: Actor,
  doctorId: string,
  input: {
    startsAt: Date;
    endsAt: Date;
    slotMinutes: number;
    capacity: number;
    room: string;
    active?: boolean;
  },
  id?: string,
) {
  permit(actor, ['ADMIN', 'STAFF']);
  assert(
    input.endsAt > input.startsAt && input.endsAt.getTime() - input.startsAt.getTime() <= 86400000,
    422,
    'INVALID_SCHEDULE',
    'Schedule must be positive and at most one day',
  );
  assert(
    (input.endsAt.getTime() - input.startsAt.getTime()) % (input.slotMinutes * 60000) === 0,
    422,
    'INVALID_SCHEDULE',
    'Schedule must contain complete slots',
  );
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hospital.doctors WHERE id = ${doctorId} FOR UPDATE`;
    found(await tx.doctor.findFirst({ where: { id: doctorId, active: true } }));
    if (id) {
      found(await tx.doctorSchedule.findFirst({ where: { id, doctorId } }));
      assert(
        (await tx.appointment.count({
          where: { scheduleId: id, status: { not: 'CANCELLED' } },
        })) === 0,
        409,
        'SCHEDULE_IN_USE',
        'Cannot change a booked schedule',
      );
    }
    const overlap = await tx.doctorSchedule.count({
      where: {
        doctorId,
        active: true,
        startsAt: { lt: input.endsAt },
        endsAt: { gt: input.startsAt },
        ...(id ? { id: { not: id } } : {}),
      },
    });
    assert(
      overlap === 0 || input.active === false,
      409,
      'SCHEDULE_OVERLAP',
      'Schedule overlaps another schedule',
    );
    const data = id
      ? await tx.doctorSchedule.update({ where: { id }, data: input })
      : await tx.doctorSchedule.create({ data: { ...input, doctorId } });
    await audit(tx, actor, 'SCHEDULE_SAVE', data.id);
    return data;
  });
}
