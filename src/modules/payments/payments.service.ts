import { db, transaction } from '../../config/database';
import { Actor, invoiceScope, audit } from '../../utils/access';
import { assert, found } from '../../utils/errors';
import { invoiceTotal } from '../invoices/invoices.service';
import { PaymentProvider, MockPaymentProvider } from '../../integrations/contracts';
import { paging, paged } from '../../utils/http';
export class PaymentService {
  constructor(private provider: PaymentProvider = new MockPaymentProvider()) {}
  async pay(actor: Actor, invoiceId: string, key: string) {
    const scope = invoiceScope(actor);
    return transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM hospital.invoices WHERE id = ${invoiceId} FOR UPDATE`;
      const invoice = found(
        await tx.invoice.findFirst({
          where: { AND: [{ id: invoiceId }, scope] },
          include: { items: true },
        }),
      );
      const existing = await tx.payment.findUnique({ where: { idempotencyKey: key } });
      if (existing) {
        assert(
          existing.invoiceId === invoiceId && existing.userId === actor.id,
          409,
          'IDEMPOTENCY_CONFLICT',
          'Idempotency key belongs to another request',
        );
        return existing;
      }
      assert(invoice.status === 'UNPAID', 409, 'ALREADY_PAID', 'Invoice is not payable');
      assert(
        invoice.total.equals(invoiceTotal(invoice.items)),
        409,
        'TOTAL_MISMATCH',
        'Invoice total does not match line items',
      );
      assert(
        this.provider.name === 'MOCK',
        503,
        'PROVIDER_NOT_ENABLED',
        'Real payment providers are not enabled',
      );
      const response = await this.provider.charge({
        invoiceId,
        amount: invoice.total,
        idempotencyKey: key,
      });
      const payment = await tx.payment.create({
        data: {
          invoiceId,
          userId: actor.id,
          idempotencyKey: key,
          provider: this.provider.name,
          providerReference: response.reference,
          status: response.status,
          amount: invoice.total,
        },
      });
      if (response.status === 'SUCCEEDED')
        await tx.invoice.update({ where: { id: invoiceId }, data: { status: 'PAID' } });
      await audit(tx, actor, 'PAYMENT_MOCK', payment.id);
      return payment;
    });
  }
  async list(actor: Actor, query: unknown) {
    const scope = invoiceScope(actor);
    const p = paging(query);
    const where = { invoice: scope, ...(actor.role === 'PATIENT' ? { userId: actor.id } : {}) };
    const [data, total] = await db.$transaction([
      db.payment.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      db.payment.count({ where }),
    ]);
    return paged(data, total, p);
  }
}
export const payments = new PaymentService();
