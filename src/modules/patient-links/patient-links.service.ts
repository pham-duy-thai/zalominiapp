import { createHash, randomBytes } from 'node:crypto';
import { db, transaction, Tx } from '../../config/database';
import { Actor, audit, patientScope, permit, staff } from '../../utils/access';
import { assert, found } from '../../utils/errors';
export const linkHash = (code: string) => createHash('sha256').update(code).digest('hex');
const patientSelect = {
  id: true,
  code: true,
  fullName: true,
  dateOfBirth: true,
  gender: true,
  phone: true,
  address: true,
} as const;
export async function linkedPatients(actor: Actor, tx: Tx = db) {
  permit(actor, ['PATIENT']);
  const patients = await tx.patient.findMany({
    where: patientScope(actor),
    select: {
      ...patientSelect,
      links: { where: { userId: actor.id, revokedAt: null }, select: { relationship: true } },
    },
    orderBy: { fullName: 'asc' },
  });
  return patients.map(({ links, ...patient }) => ({
    ...patient,
    relationship: links[0]?.relationship ?? 'SELF',
  }));
}
export async function invite(
  actor: Actor,
  patientId: string,
  relationship: 'SELF' | 'GUARDIAN',
  expiresInMinutes: number,
) {
  permit(actor, staff);
  const code = `MA-${randomBytes(32).toString('base64url')}`;
  return transaction(async (tx) => {
    found(await tx.patient.findFirst({ where: { id: patientId, active: true } }));
    const invitation = await tx.patientLinkInvitation.create({
      data: {
        patientId,
        createdById: actor.id,
        relationship,
        tokenHash: linkHash(code),
        expiresAt: new Date(Date.now() + expiresInMinutes * 60000),
      },
    });
    await audit(tx, actor, 'PATIENT_LINK_INVITATION', patientId);
    return { linkCode: code, expiresAt: invitation.expiresAt, relationship };
  });
}
export async function link(actor: Actor, code: string) {
  permit(actor, ['PATIENT']);
  const tokenHash = linkHash(code);
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hospital.patient_link_invitations WHERE "tokenHash"=${'tokenHash'} FOR UPDATE`;
    const invitation = await tx.patientLinkInvitation.findUnique({
      where: { tokenHash },
      include: { patient: { select: { active: true } } },
    });
    assert(
      invitation &&
        invitation.patient.active &&
        invitation.expiresAt > new Date() &&
        (!invitation.usedAt || invitation.usedById === actor.id),
      422,
      'LINK_CODE_INVALID',
      'Link code is invalid or expired',
    );
    if (invitation.usedAt) {
      const existing = await tx.patientLink.findUnique({
        where: { userId_patientId: { userId: actor.id, patientId: invitation.patientId } },
      });
      assert(
        existing && !existing.revokedAt,
        422,
        'LINK_CODE_INVALID',
        'Link code is invalid or expired',
      );
    } else {
      await tx.patientLink.upsert({
        where: { userId_patientId: { userId: actor.id, patientId: invitation.patientId } },
        create: {
          userId: actor.id,
          patientId: invitation.patientId,
          relationship: invitation.relationship,
        },
        update: {
          revokedAt: null,
          relationship: invitation.relationship,
          verificationMethod: 'STAFF_INVITATION',
        },
      });
      await tx.patientLinkInvitation.update({
        where: { id: invitation.id },
        data: { usedAt: new Date(), usedById: actor.id },
      });
      await audit(tx, actor, 'PATIENT_LINK', invitation.patientId);
    }
    return found(
      (await linkedPatients(actor, tx)).find((patient) => patient.id === invitation.patientId),
    );
  });
}
export async function revoke(actor: Actor, linkId: string) {
  permit(actor, staff);
  return transaction(async (tx) => {
    const link = found(await tx.patientLink.findUnique({ where: { id: linkId } }));
    await tx.patientLink.update({ where: { id: linkId }, data: { revokedAt: new Date() } });
    await audit(tx, actor, 'PATIENT_LINK_REVOKE', link.patientId);
    return null;
  });
}
