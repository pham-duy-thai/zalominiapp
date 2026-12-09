import { db, transaction } from '../../config/database';
import { env } from '../../config/env';
import { zaloAuthentication } from '../../integrations/zalo-authentication';
import { assert } from '../../utils/errors';
import { audit } from '../../utils/access';
import { issueSession, publicUser } from './auth.service';
import { linkedPatients } from '../patient-links/patient-links.service';
export async function signInWithZalo(accessToken: string) {
  const verified = await zaloAuthentication.verify(accessToken);
  return transaction(async (tx) => {
    const identity = await tx.authIdentity.findUnique({
      where: {
        provider_appId_subject: {
          provider: 'ZALO',
          appId: env.ZALO_MINI_APP_ID,
          subject: verified.zaloUserId,
        },
      },
      include: { user: true },
    });
    const user =
      identity?.user ??
      (await tx.user.create({
        data: {
          role: 'PATIENT',
          identities: {
            create: { provider: 'ZALO', appId: env.ZALO_MINI_APP_ID, subject: verified.zaloUserId },
          },
        },
      }));
    assert(
      user.active && user.role === 'PATIENT',
      403,
      'ACCOUNT_DISABLED',
      'Account is unavailable',
    );
    const actor = { id: user.id, role: 'PATIENT' as const };
    const tokens = await issueSession(tx, user);
    await audit(tx, actor, 'AUTH_ZALO', user.id);
    return {
      ...tokens,
      user: await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: publicUser }),
      patients: await linkedPatients(actor, tx),
    };
  });
}
