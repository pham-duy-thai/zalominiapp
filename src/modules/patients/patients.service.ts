import { Prisma } from '@prisma/client';
import { db, transaction } from '../../config/database';
import {
  Actor,
  permit,
  staff,
  patientScope,
  selectedPatientScope,
  audit,
} from '../../utils/access';
import { found, assert } from '../../utils/errors';
import { paging, paged } from '../../utils/http';
import { z } from 'zod';
export async function list(actor: Actor, query: unknown) {
  const p = paging(query);
  const filters = z.object({ gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional() }).parse(query);
  const where: Prisma.PatientWhereInput = {
    AND: [
      patientScope(actor),
      { active: true },
      filters,
      p.search
        ? { OR: [{ fullName: { contains: p.search } }, { code: { contains: p.search } }] }
        : {},
    ],
  };
  const [data, total] = await db.$transaction([
    db.patient.findMany({ where, skip: p.skip, take: p.limit, orderBy: { code: 'asc' } }),
    db.patient.count({ where }),
  ]);
  return paged(data, total, p);
}
export async function get(actor: Actor, id: string) {
  const data = found(
    await db.patient.findFirst({
      where: {
        AND: [
          { id, active: true },
          actor.role === 'PATIENT' && actor.patientId
            ? selectedPatientScope(actor)
            : patientScope(actor),
        ],
      },
    }),
  );
  await audit(db, actor, 'PATIENT_READ', id);
  return data;
}
export async function create(
  actor: Actor,
  input: {
    fullName: string;
    dateOfBirth: string;
    gender: string;
    phone?: string | null;
    address?: string | null;
    code: string;
    userId?: string;
  },
) {
  permit(actor, staff);
  return transaction(async (tx) => {
    if (input.userId) {
      const user = await tx.user.findUnique({ where: { id: input.userId } });
      assert(
        user?.active && user.role === 'PATIENT',
        422,
        'INVALID_USER',
        'Patient account required',
      );
    }
    const data = await tx.patient.create({
      data: { ...input, dateOfBirth: new Date(input.dateOfBirth) },
    });
    await audit(tx, actor, 'PATIENT_CREATE', data.id);
    return data;
  });
}
export async function update(
  actor: Actor,
  id: string,
  input: {
    fullName?: string;
    dateOfBirth?: string;
    gender?: string;
    phone?: string | null;
    address?: string | null;
  },
) {
  permit(actor, ['ADMIN', 'STAFF', 'PATIENT']);
  return transaction(async (tx) => {
    found(
      await tx.patient.findFirst({
        where: {
          AND: [
            { id, active: true },
            actor.role === 'PATIENT' ? selectedPatientScope(actor) : patientScope(actor),
          ],
        },
      }),
    );
    const data = await tx.patient.update({
      where: { id },
      data: {
        ...input,
        ...(input.dateOfBirth ? { dateOfBirth: new Date(input.dateOfBirth) } : {}),
      },
    });
    await audit(tx, actor, 'PATIENT_UPDATE', id);
    return data;
  });
}
export async function remove(actor: Actor, id: string) {
  permit(actor, staff);
  return transaction(async (tx) => {
    found(await tx.patient.findFirst({ where: { id, active: true } }));
    await tx.patient.update({ where: { id }, data: { active: false } });
    await audit(tx, actor, 'PATIENT_DEACTIVATE', id);
    return null;
  });
}
