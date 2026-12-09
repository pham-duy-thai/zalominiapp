import { QueueStatus } from '../../utils/types';
import { db, transaction } from '../../config/database';
import { Actor, staff, allRoles, permit, appointmentScope, audit } from '../../utils/access';
import { assert, found } from '../../utils/errors';
export function hospitalDate(at: Date) {
  return new Date(`${new Date(at.getTime() + 7 * 3600000).toISOString().slice(0, 10)}T00:00:00Z`);
}
export async function issue(actor: Actor, appointmentId: string) {
  permit(actor, staff);
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hospital.appointments WHERE id = ${appointmentId} FOR UPDATE`;
    const appointment = found(
      await tx.appointment.findUnique({
        where: { id: appointmentId },
        include: { schedule: true },
      }),
    );
    assert(
      appointment.status === 'CONFIRMED',
      409,
      'NOT_CONFIRMED',
      'Appointment must be confirmed',
    );
    const date = hospitalDate(new Date());
    assert(
      hospitalDate(appointment.startsAt).getTime() === date.getTime(),
      409,
      'WRONG_DAY',
      'Tickets can only be issued on the appointment day',
    );
    const existing = await tx.queueTicket.findUnique({ where: { appointmentId } });
    if (existing) return existing;
    const counter = await tx.queueCounter.upsert({
      where: { date_room: { date, room: appointment.schedule.room } },
      create: { date, room: appointment.schedule.room, lastNumber: 1 },
      update: { lastNumber: { increment: 1 } },
    });
    const ticket = await tx.queueTicket.create({
      data: { appointmentId, counterId: counter.id, number: counter.lastNumber },
    });
    await audit(tx, actor, 'QUEUE_ISSUE', ticket.id);
    return ticket;
  });
}
export async function list(actor: Actor, date: Date, room: string) {
  permit(actor, allRoles);
  const counter = await db.queueCounter.findUnique({ where: { date_room: { date, room } } });
  if (!counter) return { current: null, tickets: [], waiting: 0 };
  const [current, tickets, waiting] = await db.$transaction([
    db.queueTicket.findFirst({
      where: { counterId: counter.id, status: { in: ['CALLED', 'SERVING'] } },
      select: { number: true, status: true },
      orderBy: { updatedAt: 'desc' },
    }),
    db.queueTicket.findMany({
      where: { counterId: counter.id, appointment: appointmentScope(actor) },
      orderBy: { number: 'asc' },
    }),
    db.queueTicket.count({ where: { counterId: counter.id, status: 'WAITING' } }),
  ]);
  return { current, tickets, waiting };
}
export function checkQueueTransition(from: QueueStatus, to: QueueStatus) {
  const states: Record<QueueStatus, QueueStatus[]> = {
    WAITING: ['CALLED', 'CANCELLED'],
    CALLED: ['SERVING', 'CANCELLED'],
    SERVING: ['COMPLETED'],
    COMPLETED: [],
    CANCELLED: [],
  };
  assert(states[from].includes(to), 409, 'INVALID_TRANSITION', 'Queue transition not allowed');
}
export async function change(actor: Actor, id: string, status: QueueStatus) {
  permit(actor, staff);
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hospital.queue_tickets WHERE id = ${id} FOR UPDATE`;
    const ticket = found(await tx.queueTicket.findUnique({ where: { id } }));
    checkQueueTransition(ticket.status as QueueStatus, status);
    const data = await tx.queueTicket.update({ where: { id }, data: { status } });
    await audit(tx, actor, `QUEUE_${status}`, id);
    return data;
  });
}
