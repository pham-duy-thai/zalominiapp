import { db, transaction } from '../../config/database';
import { Actor, permit, allRoles, clinical, recordScope, audit } from '../../utils/access';
import { assert, found } from '../../utils/errors';
import { paging, paged } from '../../utils/http';
import {
  ClinicalRepository,
  PrismaClinicalRepository,
} from '../../integrations/clinical.repository';
export class MedicalRecordService {
  constructor(private repository: ClinicalRepository = new PrismaClinicalRepository()) {}
  async list(actor: Actor, query: unknown, patientId?: string) {
    permit(actor, allRoles);
    const p = paging(query);
    const { data, total } = await this.repository.records(
      { AND: [recordScope(actor), patientId ? { patientId } : {}] },
      p.skip,
      p.limit,
    );
    await audit(db, actor, 'MEDICAL_RECORD_LIST', patientId ?? actor.id);
    return paged(data, total, p);
  }
  async get(actor: Actor, id: string) {
    permit(actor, allRoles);
    const data = found(await this.repository.record({ AND: [{ id }, recordScope(actor)] }));
    await audit(db, actor, 'MEDICAL_RECORD_READ', id);
    return data;
  }
  async create(
    actor: Actor,
    input: { appointmentId: string; diagnosis: string; treatment: string; published: boolean },
  ) {
    permit(actor, clinical);
    return transaction(async (tx) => {
      const a = found(
        await tx.appointment.findFirst({
          where: {
            id: input.appointmentId,
            ...(actor.role === 'DOCTOR' ? { schedule: { doctor: { userId: actor.id } } } : {}),
          },
          include: { schedule: true },
        }),
      );
      assert(
        a.status === 'CONFIRMED' || a.status === 'COMPLETED',
        409,
        'INVALID_APPOINTMENT',
        'Confirmed or completed visit required',
      );
      assert(a.startsAt <= new Date(), 409, 'NOT_STARTED', 'Visit has not started');
      const data = await tx.medicalRecord.create({
        data: {
          ...input,
          patientId: a.patientId,
          doctorId: a.schedule.doctorId,
          visitedAt: a.startsAt,
        },
      });
      await audit(tx, actor, 'MEDICAL_RECORD_CREATE', data.id);
      return data;
    });
  }
  async publish(actor: Actor, id: string) {
    permit(actor, clinical);
    return transaction(async (tx) => {
      found(await tx.medicalRecord.findFirst({ where: { AND: [{ id }, recordScope(actor)] } }));
      const data = await tx.medicalRecord.update({ where: { id }, data: { published: true } });
      await audit(tx, actor, 'MEDICAL_RECORD_PUBLISH', id);
      return data;
    });
  }
}
export const medicalRecords = new MedicalRecordService();
