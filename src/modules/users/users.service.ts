import bcrypt from 'bcrypt';
import { db, transaction } from '../../config/database';
import { Actor, permit, audit } from '../../utils/access';
import { Role } from '../../utils/types';
import { assert } from '../../utils/errors';
import { paging, paged } from '../../utils/http';
import { publicUser } from '../auth/auth.service';
export async function list(actor: Actor, query: unknown) {
  permit(actor, ['ADMIN']);
  const p = paging(query);
  const where = p.search ? { email: { contains: p.search } } : {};
  const [data, total] = await db.$transaction([
    db.user.findMany({
      where,
      select: publicUser,
      skip: p.skip,
      take: p.limit,
      orderBy: { email: 'asc' },
    }),
    db.user.count({ where }),
  ]);
  return paged(data, total, p);
}
export async function create(actor: Actor, input: { email: string; password: string; role: Role }) {
  permit(actor, ['ADMIN']);
  const passwordHash = await bcrypt.hash(input.password, 12);
  return transaction(async (tx) => {
    const data = await tx.user.create({
      data: { email: input.email, passwordHash, role: input.role },
      select: publicUser,
    });
    await audit(tx, actor, 'USER_CREATE', data.id);
    return data;
  });
}
export async function update(actor: Actor, id: string, input: { active: boolean }) {
  permit(actor, ['ADMIN']);
  assert(id !== actor.id, 409, 'SELF_UPDATE', 'Cannot deactivate your own account');
  return transaction(async (tx) => {
    const data = await tx.user.update({
      where: { id },
      data: { active: input.active, tokenVersion: { increment: 1 } },
      select: publicUser,
    });
    await tx.refreshSession.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit(tx, actor, 'USER_STATUS_UPDATE', id);
    return data;
  });
}
