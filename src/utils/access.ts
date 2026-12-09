import { Prisma } from '@prisma/client';
import { Role } from './types';
import { assert } from './errors';
import { db, transaction, Tx } from '../config/database';
export type Actor = { id: string; role: Role; patientId?: string; doctorId?: string };
export const staff: Role[] = ['ADMIN', 'STAFF'];
export const clinical: Role[] = ['ADMIN', 'STAFF', 'DOCTOR'];
export const allRoles: Role[] = ['ADMIN', 'STAFF', 'DOCTOR', 'PATIENT'];
export function permit(actor: Actor, roles: Role[]) {
  assert(roles.includes(actor.role), 403, 'FORBIDDEN', 'Insufficient permission');
}
export function patientScope(actor: Actor): Prisma.PatientWhereInput {
  if (actor.role === 'PATIENT')
    return {
      active: true,
      OR: [{ userId: actor.id }, { links: { some: { userId: actor.id, revokedAt: null } } }],
    };
  if (actor.role === 'DOCTOR')
    return {
      appointments: {
        some: { schedule: { doctor: { userId: actor.id } }, status: { not: 'CANCELLED' } },
      },
    };
  return {};
}
export function selectedPatientScope(actor: Actor): Prisma.PatientWhereInput {
  assert(actor.patientId, 409, 'ACTIVE_PATIENT_REQUIRED', 'Select a linked patient profile first');
  return { AND: [{ id: actor.patientId }, patientScope(actor)] };
}
export function recordScope(actor: Actor): Prisma.MedicalRecordWhereInput {
  if (actor.role === 'PATIENT') return { patient: selectedPatientScope(actor), published: true };
  if (actor.role === 'DOCTOR') return { doctor: { userId: actor.id } };
  return {};
}
export function appointmentScope(actor: Actor): Prisma.AppointmentWhereInput {
  if (actor.role === 'PATIENT') return { patient: selectedPatientScope(actor) };
  if (actor.role === 'DOCTOR') return { schedule: { doctor: { userId: actor.id } } };
  return {};
}
export function invoiceScope(actor: Actor): Prisma.InvoiceWhereInput {
  permit(actor, ['ADMIN', 'STAFF', 'PATIENT']);
  return actor.role === 'PATIENT' ? { patient: selectedPatientScope(actor) } : {};
}
export async function audit(tx: Tx, actor: Actor, action: string, entityId: string) {
  // No caller needs a returned audit row. A single INSERT avoids Prisma's create/read-back
  // lock conversion when simultaneous patient screens append to the same audit indexes.
  const write = (client: Tx) =>
    client.auditLog.createMany({ data: [{ userId: actor.id, action, entityId }] });
  // Read endpoints audit after fetching. Retry an independent audit transaction on SQL Server
  // deadlocks; an audit inside a business transaction is retried with its parent transaction.
  if (tx === db) await transaction(write, 'ReadCommitted');
  else await write(tx);
}
