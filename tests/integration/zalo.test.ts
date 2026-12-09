import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { db } from '../../src/config/database';
import { createApp } from '../../src/app';
import { zaloAuthentication } from '../../src/integrations/zalo-authentication';
import { ApiError } from '../../src/utils/errors';
const app = createApp(),
  prefix = `ZIT-${randomUUID().slice(0, 8)}`;
const staffId = randomUUID(),
  patientIds = [randomUUID(), randomUUID()],
  userIds: string[] = [];
let staffToken: string;
const tokens: string[] = [];
const subjects = [`${prefix}-one`, `${prefix}-two`];
let code: string, linkId: string;
const api = (
  method: 'get' | 'post' | 'delete',
  path: string,
  token = tokens[0],
  patientId?: string,
) => {
  const r = request(app)[method](`/api/v1${path}`).auth(token, { type: 'bearer' });
  return patientId ? r.set('X-Patient-Id', patientId) : r;
};
beforeAll(async () => {
  vi.spyOn(zaloAuthentication, 'verify').mockImplementation(async (token) => {
    const index = ['official-test-token-one', 'official-test-token-two'].indexOf(token);
    if (index < 0) throw new ApiError(401, 'ZALO_INVALID_TOKEN', 'Invalid Zalo token');
    return { zaloUserId: subjects[index] };
  });
  await db.user.create({ data: { id: staffId, email: `${prefix}@demo.invalid`, role: 'STAFF' } });
  staffToken = jwt.sign({ version: 0 }, process.env.JWT_ACCESS_SECRET!, {
    subject: staffId,
    issuer: 'hospital-api',
    audience: 'hospital-client',
    expiresIn: '15m',
  });
  for (let i = 0; i < 2; i++)
    await db.patient.create({
      data: {
        id: patientIds[i],
        code: `${prefix}-P${i}`,
        fullName: `Synthetic linked patient ${i}`,
        dateOfBirth: new Date('2000-01-01'),
        gender: 'OTHER',
      },
    });
});
afterAll(async () => {
  await db.$transaction(async (tx) => {
    const ids = [staffId, ...userIds];
    await tx.auditLog.deleteMany({ where: { userId: { in: ids } } });
    await tx.refreshSession.deleteMany({ where: { userId: { in: ids } } });
    await tx.notification.deleteMany({ where: { userId: { in: ids } } });
    await tx.patientLinkInvitation.deleteMany({ where: { createdById: staffId } });
    await tx.patientLink.deleteMany({ where: { userId: { in: userIds } } });
    await tx.authIdentity.deleteMany({ where: { subject: { in: subjects } } });
    await tx.patient.deleteMany({ where: { id: { in: patientIds } } });
    await tx.user.deleteMany({ where: { id: { in: ids } } });
  });
  vi.restoreAllMocks();
  await db.$disconnect();
});
describe.sequential('passwordless Zalo and linked profiles', () => {
  it('rejects bare IDs, extra identity claims and invalid tokens', async () => {
    expect(
      (await request(app).post('/api/v1/auth/zalo').send({ zaloUserId: '12345' })).status,
    ).toBe(422);
    expect(
      (
        await request(app)
          .post('/api/v1/auth/zalo')
          .send({ accessToken: 'official-test-token-one', zaloUserId: 'spoofed' })
      ).status,
    ).toBe(422);
    expect(
      (await request(app).post('/api/v1/auth/zalo').send({ accessToken: 'unverified-token-value' }))
        .status,
    ).toBe(401);
  });
  it('creates passwordless accounts, allows null emails and reuses existing identities', async () => {
    for (const accessToken of ['official-test-token-one', 'official-test-token-two']) {
      const r = await request(app).post('/api/v1/auth/zalo').send({ accessToken });
      expect(r.status).toBe(200);
      tokens.push(r.body.data.accessToken);
      userIds.push(r.body.data.user.id);
      expect(r.body.data.patients).toEqual([]);
      expect(r.body.data.user.passwordHash).toBeUndefined();
      const user = await db.user.findUniqueOrThrow({ where: { id: r.body.data.user.id } });
      expect(user.passwordHash).toBeNull();
      expect(user.email).toBeNull();
    }
    const again = await request(app)
      .post('/api/v1/auth/zalo')
      .send({ accessToken: 'official-test-token-one' });
    expect(again.body.data.user.id).toBe(userIds[0]);
  });
  it('requires a selected profile and does not allow unlinked selection', async () => {
    expect((await api('get', '/medical-records')).body.meta.code).toBe('ACTIVE_PATIENT_REQUIRED');
    expect((await api('get', '/patient-links')).body.data).toEqual([]);
    expect((await api('get', '/patients/me', tokens[0], patientIds[0])).status).toBe(403);
    expect(
      (
        await api('post', '/patient-links/invitations').send({
          patientId: patientIds[0],
          relationship: 'SELF',
        })
      ).status,
    ).toBe(403);
  });
  it('only staff can issue a hashed single-use link code', async () => {
    const r = await api('post', '/patient-links/invitations', staffToken).send({
      patientId: patientIds[0],
      relationship: 'SELF',
    });
    expect(r.status).toBe(201);
    code = r.body.data.linkCode;
    expect(code).toMatch(/^MA-[\w-]{43}$/);
    const invitation = await db.patientLinkInvitation.findFirstOrThrow({
      where: { createdById: staffId },
    });
    expect(invitation.tokenHash).not.toBe(code);
    expect(invitation.tokenHash).toHaveLength(64);
    expect((await api('post', '/patient-links').send({ patientId: patientIds[0] })).status).toBe(
      422,
    );
  });
  it('concurrent claims by different accounts yield a single linked account', async () => {
    const r = await Promise.all(
      [tokens[0], tokens[1]].map((token) =>
        api('post', '/patient-links', token).send({ linkCode: code }),
      ),
    );
    expect(r.map((x) => x.status).sort()).toEqual([201, 422]);
    // Keep the successful account as tokens[0] for subsequent profile checks.
    if (r[1].status === 201) {
      [tokens[0], tokens[1]] = [tokens[1], tokens[0]];
      [userIds[0], userIds[1]] = [userIds[1], userIds[0]];
    }
    const links = await db.patientLink.findMany({ where: { patientId: patientIds[0] } });
    expect(links).toHaveLength(1);
    linkId = links[0].id;
    expect((await api('post', '/patient-links').send({ linkCode: code })).status).toBe(201);
  });
  it('loads linked profiles and restricts all operations to the selected profile', async () => {
    const invitation = await api('post', '/patient-links/invitations', staffToken).send({
      patientId: patientIds[1],
      relationship: 'GUARDIAN',
    });
    expect(
      (await api('post', '/patient-links').send({ linkCode: invitation.body.data.linkCode }))
        .status,
    ).toBe(201);
    const profiles = await api('get', '/patient-links');
    expect(profiles.body.data).toHaveLength(2);
    expect((await api('get', '/patients/me', tokens[0], patientIds[1])).body.data.id).toBe(
      patientIds[1],
    );
    expect((await api('get', '/medical-records', tokens[0], patientIds[1])).status).toBe(200);
    expect((await api('get', '/patients/me', tokens[1], patientIds[1])).status).toBe(403);
    const invoice = await db.invoice.create({
      data: {
        patientId: patientIds[1],
        code: `${prefix}-INV`,
        total: '1.00',
        items: { create: { description: 'Synthetic', quantity: 1, unitPrice: '1.00' } },
      },
    });
    try {
      expect((await api('get', `/invoices/${invoice.id}`, tokens[0], patientIds[0])).status).toBe(
        404,
      );
      expect((await api('get', `/invoices/${invoice.id}`, tokens[0], patientIds[1])).status).toBe(
        200,
      );
    } finally {
      await db.invoiceItem.deleteMany({ where: { invoiceId: invoice.id } });
      await db.invoice.delete({ where: { id: invoice.id } });
    }
  });
  it('revocation immediately blocks existing JWTs from the removed profile', async () => {
    expect((await api('delete', `/patient-links/${linkId}`, staffToken)).status).toBe(200);
    expect((await api('get', '/patients/me', tokens[0], patientIds[0])).body.meta.code).toBe(
      'ACTIVE_PATIENT_FORBIDDEN',
    );
    const list = await api('get', '/patient-links');
    expect(list.body.data.map((p: { id: string }) => p.id)).not.toContain(patientIds[0]);
    expect((await api('post', '/patient-links').send({ linkCode: code })).status).toBe(422);
  });
  it('expired link codes do not expose or link patient data', async () => {
    const invitation = await api('post', '/patient-links/invitations', staffToken).send({
      patientId: patientIds[0],
      relationship: 'SELF',
    });
    await db.patientLinkInvitation.updateMany({
      where: { createdById: staffId, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const r = await api('post', '/patient-links', tokens[1]).send({
      linkCode: invitation.body.data.linkCode,
    });
    expect(r.status).toBe(422);
    expect(r.body.data).toBeNull();
  });
});
