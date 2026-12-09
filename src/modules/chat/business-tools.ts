import { db } from '../../config/database';
import { Actor } from '../../utils/access';
import * as appointments from '../appointments/appointments.service';
import * as doctors from '../doctors/doctors.service';
import * as invoices from '../invoices/invoices.service';
import { labResults } from '../lab-results/lab-results.service';
import { medicalRecords } from '../medical-records/medical-records.service';
import { Draft, Slot } from './chat.types';

export const business = {
  specialties: () =>
    db.specialty.findMany({
      where: { active: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true },
    }),
  doctors: (specialtyId?: string, offset = 0) =>
    doctors.list({ specialtyId, page: offset + 1, limit: 4 }),
  doctor: doctors.detail,
  hospital: () => db.hospitalInfo.findUnique({ where: { id: 1 } }),
  book: appointments.book,
  appointment: appointments.get,
  upcoming: (actor: Actor, page: number) =>
    appointments.list(actor, { view: 'upcoming', order: 'asc', limit: 4, page }),
  appointments: (actor: Actor) => appointments.list(actor, { limit: 1 }),
  records: (actor: Actor) => medicalRecords.list(actor, { limit: 1 }),
  results: (actor: Actor) => labResults.list(actor, { limit: 1 }),
  invoices: (actor: Actor) => invoices.list(actor, { limit: 1 }),
  async slots(draft: Draft): Promise<Slot[]> {
    const { date, doctorId, specialtyId, period, time, rescheduleId } = draft;
    const start = new Date(`${date}T00:00:00+07:00`);
    const end = new Date(start.getTime() + 86400000);
    const schedules = await db.doctorSchedule.findMany({
      where: {
        active: true,
        startsAt: { lt: end },
        endsAt: { gt: start },
        doctor: { id: doctorId, active: true, specialtyId, specialty: { active: true } },
      },
      include: { doctor: { select: { fullName: true } } },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    const original = rescheduleId
      ? await db.appointment.findUnique({
          where: { id: rescheduleId },
          select: { scheduleId: true, startsAt: true },
        })
      : null;
    const counts = await db.appointment.groupBy({
      by: ['scheduleId', 'startsAt'],
      where: {
        schedule: {
          active: true,
          doctor: { id: doctorId, active: true, specialtyId, specialty: { active: true } },
        },
        startsAt: { gte: start, lt: end },
        status: { not: 'CANCELLED' },
      },
      _count: true,
    });
    const used = new Map(
      counts.map((item) => [`${item.scheduleId}/${item.startsAt.toISOString()}`, item._count]),
    );
    const output: Slot[] = [];
    const now = Date.now();
    for (const schedule of schedules) {
      const step = schedule.slotMinutes * 60000;
      if (step <= 0) continue;
      for (
        let t = schedule.startsAt.getTime();
        t + step <= schedule.endsAt.getTime() && t < end.getTime();
        t += step
      ) {
        if (t <= now || t < start.getTime()) continue;
        if (original?.scheduleId === schedule.id && original.startsAt.getTime() === t) continue;
        const local = new Date(t + 7 * 3600000).toISOString().slice(11, 16);
        if ((time && time !== local) || (period && (local < '12:00' ? 'am' : 'pm') !== period))
          continue;
        const at = new Date(t).toISOString();
        if ((used.get(`${schedule.id}/${at}`) ?? 0) >= schedule.capacity) continue;
        output.push({
          scheduleId: schedule.id,
          at,
          doctorId: schedule.doctorId,
          doctor: schedule.doctor.fullName,
          room: schedule.room,
        });
      }
    }
    return output.sort((a, b) => a.at.localeCompare(b.at));
  },
};
