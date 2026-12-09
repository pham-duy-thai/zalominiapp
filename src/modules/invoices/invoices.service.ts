import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { db, transaction } from '../../config/database';
import { Actor, permit, staff, invoiceScope, audit } from '../../utils/access';
import { found, assert } from '../../utils/errors';
import { paging, paged } from '../../utils/http';
export function invoiceTotal(items: { quantity: number; unitPrice: string | Prisma.Decimal }[]) {
  return items.reduce(
    (sum, i) => sum.add(new Prisma.Decimal(i.unitPrice).mul(i.quantity)),
    new Prisma.Decimal(0),
  );
}
export async function list(actor: Actor, query: unknown) {
  const where = invoiceScope(actor);
  const p = paging(query);
  return transaction(async (tx) => {
    const data = await tx.invoice.findMany({
      where,
      skip: p.skip,
      take: p.limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    const total = await tx.invoice.count({ where });
    await audit(tx, actor, 'INVOICE_LIST', actor.id);
    return paged(data, total, p);
  }, 'ReadCommitted');
}
export async function get(actor: Actor, id: string) {
  const data = found(
    await db.invoice.findFirst({
      where: { AND: [{ id }, invoiceScope(actor)] },
      include: {
        items: true,
        payments: {
          select: { id: true, provider: true, status: true, amount: true, createdAt: true },
        },
      },
    }),
  );
  await audit(db, actor, 'INVOICE_READ', id);
  return data;
}
export async function create(
  actor: Actor,
  input: {
    patientId: string;
    items: { description: string; quantity: number; unitPrice: string }[];
  },
) {
  permit(actor, staff);
  return transaction(async (tx) => {
    found(await tx.patient.findFirst({ where: { id: input.patientId, active: true } }));
    const total = invoiceTotal(input.items);
    assert(
      total.gt(0) && total.lt('1000000000000'),
      422,
      'INVALID_TOTAL',
      'Invoice total out of range',
    );
    const data = await tx.invoice.create({
      data: {
        patientId: input.patientId,
        code: `INV-${randomUUID()}`,
        total,
        items: { create: input.items },
      },
      include: { items: true },
    });
    await audit(tx, actor, 'INVOICE_CREATE', data.id);
    return data;
  });
}
