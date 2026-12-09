import { createHash, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { User } from '@prisma/client';
import { db, transaction, Tx } from '../../config/database';
import { env } from '../../config/env';
import { Actor, audit } from '../../utils/access';
import { Role } from '../../utils/types';
import { assert, ApiError } from '../../utils/errors';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const options = {
  algorithm: 'HS256' as const,
  issuer: 'hospital-api',
  audience: 'hospital-client',
};
export const publicUser = {
  id: true,
  email: true,
  role: true,
  active: true,
  createdAt: true,
} as const;
async function issue(tx: Tx, user: User) {
  const accessToken = jwt.sign({ version: user.tokenVersion }, env.JWT_ACCESS_SECRET, {
    ...options,
    subject: user.id,
    expiresIn: '15m',
  });
  const refreshToken = jwt.sign(
    { jti: randomUUID(), version: user.tokenVersion },
    env.JWT_REFRESH_SECRET,
    { ...options, subject: user.id, expiresIn: '7d' },
  );
  await tx.refreshSession.create({
    data: {
      userId: user.id,
      tokenHash: hash(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 86400000),
    },
  });
  return { accessToken, refreshToken, expiresIn: 900, tokenType: 'Bearer' };
}
export { issue as issueSession };
// Constant bcrypt work even when an email does not exist.
const dummyHash = bcrypt.hashSync('invalid-demo-password', 12);
export async function login(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
  assert(valid && user?.active, 401, 'INVALID_CREDENTIALS', 'Invalid credentials');
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hospital.users WHERE id = ${user.id} FOR UPDATE`;
    const fresh = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
    assert(
      fresh.active && fresh.passwordHash === user.passwordHash,
      401,
      'INVALID_CREDENTIALS',
      'Credentials changed',
    );
    await audit(tx, { id: user.id, role: user.role as Role }, 'AUTH_LOGIN', user.id);
    return issue(tx, fresh);
  });
}
export async function refresh(token: string) {
  let claims: jwt.JwtPayload;
  try {
    claims = jwt.verify(token, env.JWT_REFRESH_SECRET, options) as jwt.JwtPayload;
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired refresh token');
  }
  const outcome = await transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: claims.sub } });
    assert(
      user?.active && user.tokenVersion === claims.version,
      401,
      'INVALID_TOKEN',
      'Session revoked',
    );
    const updated = await tx.refreshSession.updateMany({
      where: {
        userId: user.id,
        tokenHash: hash(token),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { revokedAt: new Date() },
    });
    if (updated.count !== 1) {
      await tx.user.update({ where: { id: user.id }, data: { tokenVersion: { increment: 1 } } });
      await tx.refreshSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return null;
    }
    return issue(tx, user);
  });
  assert(outcome, 401, 'TOKEN_REUSED', 'Refresh token was revoked; sign in again');
  return outcome;
}
export async function logout(actor: Actor) {
  return transaction(async (tx) => {
    await tx.user.update({ where: { id: actor.id }, data: { tokenVersion: { increment: 1 } } });
    await tx.refreshSession.updateMany({
      where: { userId: actor.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit(tx, actor, 'AUTH_LOGOUT', actor.id);
    return null;
  });
}
export async function changePassword(actor: Actor, currentPassword: string, newPassword: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });
  assert(user.passwordHash, 403, 'PASSWORD_NOT_AVAILABLE', 'This account uses Zalo sign-in');
  assert(
    await bcrypt.compare(currentPassword, user.passwordHash),
    401,
    'INVALID_CREDENTIALS',
    'Current password is incorrect',
  );
  const passwordHash = await bcrypt.hash(newPassword, 12);
  return transaction(async (tx) => {
    const update = await tx.user.updateMany({
      where: { id: actor.id, passwordHash: user.passwordHash },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
    assert(update.count === 1, 409, 'CONFLICT', 'Password has changed');
    await tx.refreshSession.updateMany({
      where: { userId: actor.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit(tx, actor, 'PASSWORD_CHANGED', actor.id);
    return null;
  });
}
