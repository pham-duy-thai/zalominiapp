import { Prisma } from '@prisma/client';
import { db, transaction } from '../../config/database';
import { Actor, allRoles, clinical, permit, recordScope, audit } from '../../utils/access';
import { found } from '../../utils/errors';
import { paging, paged } from '../../utils/http';
import {
  ClinicalRepository,
  PrismaClinicalRepository,
} from '../../integrations/clinical.repository';
export function labScope(actor: Actor): Prisma.LabResultWhereInput {
  return {
    record: recordScope(actor),
    ...(actor.role === 'PATIENT' ? { publishedAt: { not: null, lte: new Date() } } : {}),
  };
}
export class LabResultService {
  constructor(private repository: ClinicalRepository = new PrismaClinicalRepository()) {}
  async list(actor: Actor, query: unknown, recordId?: string) {
    permit(actor, allRoles);
    const p = paging(query);
    const { data, total } = await this.repository.results(
      { AND: [labScope(actor), recordId ? { recordId } : {}] },
      p.skip,
      p.limit,
    );
    await audit(db, actor, 'LAB_RESULT_LIST', recordId ?? actor.id);
    return paged(data, total, p);
  }
  async get(actor: Actor, id: string) {
    permit(actor, allRoles);
    const data = found(await this.repository.result({ AND: [{ id }, labScope(actor)] }));
    await audit(db, actor, 'LAB_RESULT_READ', id);
    return data;
  }
  async create(actor: Actor, input: { recordId: string; labTestId: string; value: string }) {
    permit(actor, clinical);
    return transaction(async (tx) => {
      found(
        await tx.medicalRecord.findFirst({
          where: { AND: [{ id: input.recordId }, recordScope(actor)] },
        }),
      );
      const data = await tx.labResult.create({ data: input });
      await audit(tx, actor, 'LAB_RESULT_CREATE', data.id);
      return data;
    });
  }
  async publish(actor: Actor, id: string) {
    permit(actor, clinical);
    return transaction(async (tx) => {
      found(await tx.labResult.findFirst({ where: { id, record: recordScope(actor) } }));
      const data = await tx.labResult.update({ where: { id }, data: { publishedAt: new Date() } });
      await audit(tx, actor, 'LAB_RESULT_PUBLISH', id);
      return data;
    });
  }
}
export const labResults = new LabResultService();
