import { Prisma } from '@prisma/client';
import { AppointmentStatus } from '../../utils/types';
import { db, transaction, Tx } from '../../config/database';
import {
  Actor,
  allRoles,
  permit,
  patientScope,
  selectedPatientScope,
  appointmentScope,
  audit,
} from '../../utils/access';
import { found, assert } from '../../utils/errors';
import { paging, paged } from '../../utils/http';
import { z } from 'zod';
async function notify(tx: Tx, patientId: string, title: string) {
  const users = await tx.user.findMany({
    where: {
      active: true,
      OR: [
        { patient: { id: patientId } },
        { patientLinks: { some: { patientId, revokedAt: null } } },
      ],
    },
    select: { id: true },
  });
  if (users.length)
    await tx.notification.createMany({
      data: users.map((user) => ({
        userId: user.id,
        title,
        body: 'Please open your appointment list to view details.',
      })),
    });
}
export function validateSlot(s: { startsAt: Date; endsAt: Date; slotMinutes: number }, at: Date) {
  assert(
    at.getTime() >= s.startsAt.getTime() &&
      at.getTime() + s.slotMinutes * 60000 <= s.endsAt.getTime() &&
      (at.getTime() - s.startsAt.getTime()) % (s.slotMinutes * 60000) === 0,
    422,
    'INVALID_SLOT',
    'Time does not match a schedule slot',
  );
}
export async function book(
  actor: Actor,
  input: {
    patientId: string;
    scheduleId: string;
    specialtyId: string;
    startsAt: Date;
    reason?: string;
    rescheduleId?: string;
  },
  bookingTx?: Tx,
) {
  permit(actor, ['ADMIN', 'STAFF', 'PATIENT']);
  if (actor.role === 'PATIENT') selectedPatientScope(actor);
  if (actor.role === 'PATIENT')
    assert(
      input.patientId === actor.patientId,
      403,
      'ACTIVE_PATIENT_FORBIDDEN',
      'Booking must use the selected patient',
    );
  assert(input.startsAt > new Date(), 422, 'PAST_SLOT', 'Cannot book in the past');
  const run = async (tx: Tx) => {
    // Lock patient and schedule in a consistent order; all booking mutations use this protocol.
    await tx.$queryRaw`SELECT id FROM hospital.patients WHERE id = ${input.patientId} FOR UPDATE`;
    found(
      await tx.patient.findFirst({
        where: { AND: [{ id: input.patientId, active: true }, patientScope(actor)] },
      }),
    );
    await tx.$queryRaw`SELECT id FROM hospital.doctor_schedules WHERE id = ${input.scheduleId} FOR UPDATE`;
    const schedule = found(
      await tx.doctorSchedule.findFirst({
        where: {
          id: input.scheduleId,
          active: true,
          doctor: { active: true, specialtyId: input.specialtyId, specialty: { active: true } },
        },
      }),
    );
    validateSlot(schedule, input.startsAt);
    const reschedule = input.rescheduleId
      ? await tx.appointment.findFirst({
          where: { id: input.rescheduleId, patientId: input.patientId },
          include: { ticket: { select: { id: true } }, record: { select: { id: true } } },
        })
      : null;
    if (input.rescheduleId) {
      assert(
        reschedule &&
          ['PENDING', 'CONFIRMED'].includes(reschedule.status) &&
          reschedule.startsAt > new Date() &&
          !reschedule.ticket &&
          !reschedule.record,
        409,
        'RESCHEDULE_UNAVAILABLE',
        'Appointment cannot be rescheduled',
      );
      assert(
        reschedule.scheduleId !== schedule.id ||
          reschedule.startsAt.getTime() !== input.startsAt.getTime(),
        409,
        'SAME_SLOT',
        'Choose a different slot',
      );
    }
    const used = await tx.appointment.count({
      where: { scheduleId: schedule.id, startsAt: input.startsAt, status: { not: 'CANCELLED' } },
    });
    assert(used < schedule.capacity, 409, 'SLOT_FULL', 'This slot is fully booked');
    const end = new Date(input.startsAt.getTime() + schedule.slotMinutes * 60000);
    const existing = await tx.appointment.findMany({
      where: {
        patientId: input.patientId,
        id: reschedule ? { not: reschedule.id } : undefined,
        status: { not: 'CANCELLED' },
        startsAt: { lt: end },
      },
      include: { schedule: { select: { slotMinutes: true } } },
    });
    assert(
      !existing.some(
        (a) => a.startsAt.getTime() + a.schedule.slotMinutes * 60000 > input.startsAt.getTime(),
      ),
      409,
      'PATIENT_CONFLICT',
      'Patient has an overlapping appointment',
    );
    const data = reschedule
      ? await tx.appointment.update({
          where: { id: reschedule.id },
          data: { scheduleId: schedule.id, startsAt: input.startsAt, status: 'PENDING' },
        })
      : await tx.appointment.create({
          data: {
            patientId: input.patientId,
            scheduleId: input.scheduleId,
            startsAt: input.startsAt,
            reason: input.reason,
          },
        });
    await notify(
      tx,
      input.patientId,
      reschedule ? 'Appointment rescheduled' : 'Appointment created',
    );
    await audit(tx, actor, reschedule ? 'APPOINTMENT_RESCHEDULE' : 'APPOINTMENT_CREATE', data.id);
    return data;
  };
  return bookingTx ? run(bookingTx) : transaction(run);
}
export async function list(actor: Actor, query: unknown) {
  permit(actor, allRoles);
  const p = paging(query);
  const filters = z
    .object({
      view: z.enum(['upcoming', 'history', 'cancelled']).optional(),
      from: z.iso.datetime({ offset: true }).optional(),
      to: z.iso.datetime({ offset: true }).optional(),
      order: z.enum(['asc', 'desc']).default('desc'),
    })
    .parse(query);
  if (filters.from && filters.to)
    assert(
      new Date(filters.to) > new Date(filters.from),
      422,
      'INVALID_RANGE',
      'End must be after start',
    );
  const now = new Date();
  const viewScope =
    filters.view === 'upcoming'
      ? { status: { in: ['PENDING', 'CONFIRMED'] }, startsAt: { gte: now } }
      : filters.view === 'history'
        ? { status: { not: 'CANCELLED' }, OR: [{ startsAt: { lt: now } }, { status: 'COMPLETED' }] }
        : filters.view === 'cancelled'
          ? { status: 'CANCELLED' }
          : {};
  const where = {
    AND: [
      appointmentScope(actor),
      viewScope,
      {
        ...(filters.from || filters.to
          ? {
              startsAt: {
                ...(filters.from ? { gte: new Date(filters.from) } : {}),
                ...(filters.to ? { lt: new Date(filters.to) } : {}),
              },
            }
          : {}),
      },
    ],
  };
  const [data, total] = await db.$transaction([
    db.appointment.findMany({
      where,
      include: {
        schedule: {
          include: { doctor: { select: { id: true, fullName: true, specialtyId: true } } },
        },
      },
      orderBy: [{ startsAt: filters.order }, { id: 'asc' }],
      skip: p.skip,
      take: p.limit,
    }),
    db.appointment.count({ where }),
  ]);
  return paged(data, total, p);
}
export async function get(actor: Actor, id: string) {
  permit(actor, allRoles);
  return found(
    await db.appointment.findFirst({
      where: { AND: [{ id }, appointmentScope(actor)] },
      include: { schedule: true, ticket: true },
    }),
  );
}
export function checkTransition(from: AppointmentStatus, to: AppointmentStatus) {
  const allowed: Record<AppointmentStatus, AppointmentStatus[]> = {
    PENDING: ['CONFIRMED', 'CANCELLED'],
    CONFIRMED: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [],
    CANCELLED: [],
  };
  assert(
    allowed[from].includes(to),
    409,
    'INVALID_TRANSITION',
    'Appointment status transition not allowed',
  );
}
export async function change(actor: Actor, id: string, status: AppointmentStatus) {
  permit(
    actor,
    status === 'CANCELLED' ? ['ADMIN', 'STAFF', 'PATIENT'] : ['ADMIN', 'STAFF', 'DOCTOR'],
  );
  return transaction(async (tx) => {
    const initial = found(
      await tx.appointment.findFirst({ where: { AND: [{ id }, appointmentScope(actor)] } }),
    );
    await tx.$queryRaw`SELECT id FROM hospital.patients WHERE id = ${initial.patientId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM hospital.doctor_schedules WHERE id = ${initial.scheduleId} FOR UPDATE`;
    const data = found(
      await tx.appointment.findFirst({ where: { AND: [{ id }, appointmentScope(actor)] } }),
    );
    if (actor.role === 'PATIENT')
      assert(
        data.startsAt > new Date(),
        409,
        'CANCELLATION_CLOSED',
        'Cannot cancel an appointment that has started',
      );
    checkTransition(data.status as AppointmentStatus, status);
    if (status === 'CANCELLED')
      assert(
        !(await tx.queueTicket.count({ where: { appointmentId: id, status: 'SERVING' } })),
        409,
        'VISIT_IN_PROGRESS',
        'Cannot cancel a visit being served',
      );
    if (status === 'COMPLETED')
      assert(data.startsAt <= new Date(), 409, 'NOT_STARTED', 'Appointment has not started');
    const updated = await tx.appointment.update({ where: { id }, data: { status } });
    if (status === 'CANCELLED') {
      await tx.queueTicket.updateMany({
        where: { appointmentId: id, status: { in: ['WAITING', 'CALLED'] } },
        data: { status: 'CANCELLED' },
      });
      await notify(tx, data.patientId, 'Appointment cancelled');
    }
    await audit(tx, actor, `APPOINTMENT_${status}`, id);
    return updated;
  });
}
