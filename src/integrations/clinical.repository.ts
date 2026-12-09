import { Prisma } from '@prisma/client';
import { db } from '../config/database';
export interface ClinicalRepository {
  records(
    where: Prisma.MedicalRecordWhereInput,
    skip: number,
    take: number,
  ): Promise<{ data: unknown[]; total: number }>;
  record(where: Prisma.MedicalRecordWhereInput): Promise<unknown | null>;
  results(
    where: Prisma.LabResultWhereInput,
    skip: number,
    take: number,
  ): Promise<{ data: unknown[]; total: number }>;
  result(where: Prisma.LabResultWhereInput): Promise<unknown | null>;
}
export class PrismaClinicalRepository implements ClinicalRepository {
  async records(where: Prisma.MedicalRecordWhereInput, skip: number, take: number) {
    const [data, total] = await db.$transaction([
      db.medicalRecord.findMany({
        where,
        skip,
        take,
        orderBy: [{ visitedAt: 'desc' }, { id: 'asc' }],
        include: { doctor: { select: { id: true, fullName: true } } },
      }),
      db.medicalRecord.count({ where }),
    ]);
    return { data, total };
  }
  async record(where: Prisma.MedicalRecordWhereInput) {
    return db.medicalRecord.findFirst({
      where,
      include: { doctor: { select: { id: true, fullName: true } } },
    });
  }
  async results(where: Prisma.LabResultWhereInput, skip: number, take: number) {
    const [data, total] = await db.$transaction([
      db.labResult.findMany({
        where,
        skip,
        take,
        include: { labTest: true },
        orderBy: { id: 'asc' },
      }),
      db.labResult.count({ where }),
    ]);
    return { data, total };
  }
  async result(where: Prisma.LabResultWhereInput) {
    return db.labResult.findFirst({ where, include: { labTest: true } });
  }
}
