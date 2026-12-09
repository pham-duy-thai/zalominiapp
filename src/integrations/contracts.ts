import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { ApiError } from '../utils/errors';
export interface PaymentProvider {
  readonly name: string;
  charge(input: {
    invoiceId: string;
    amount: Prisma.Decimal;
    idempotencyKey: string;
  }): Promise<{ reference: string; status: 'SUCCEEDED' | 'FAILED' }>;
}
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'MOCK';
  async charge(_input: Parameters<PaymentProvider['charge']>[0]) {
    return { reference: `mock-${randomUUID()}`, status: 'SUCCEEDED' as const };
  }
}
export interface ZaloAuthentication {
  verify(accessToken: string): Promise<{ zaloUserId: string }>;
}
export interface NotificationSender {
  send(userId: string, title: string, body: string): Promise<void>;
}
export class UnconfiguredZaloNotifications implements NotificationSender {
  async send(_userId: string, _title: string, _body: string): Promise<void> {
    throw new ApiError(501, 'ZALO_NOT_CONFIGURED', 'Zalo delivery is not configured');
  }
}
export interface HisAdapter {
  readonly source: string;
  fetchChanges(cursor?: string): Promise<{ records: HisRecord[]; nextCursor?: string }>;
}
export interface HisRecord {
  entityType: 'patient' | 'medicalRecord' | 'labResult' | 'invoice';
  externalId: string;
  version: string;
  payload: unknown;
}
