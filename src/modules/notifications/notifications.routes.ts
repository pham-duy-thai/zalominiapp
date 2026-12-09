import { Router } from 'express';
import { db, transaction } from '../../config/database';
import { allRoles, audit, permit } from '../../utils/access';
import { endpoint, id, paging, paged } from '../../utils/http';
import { found } from '../../utils/errors';
export const notificationRoutes = Router();
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/notifications');
route(notificationRoutes, 'get', '/', 'My notifications', allRoles, async (r, a) => {
  permit(a, allRoles);
  const p = paging(r.query);
  const where = { userId: a.id };
  const [data, total] = await db.$transaction([
    db.notification.findMany({
      where,
      skip: p.skip,
      take: p.limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    }),
    db.notification.count({ where }),
  ]);
  return paged(data, total, p);
});
route(
  notificationRoutes,
  'patch',
  '/:id/read',
  'Mark my notification as read',
  allRoles,
  async (r, a) => {
    permit(a, allRoles);
    return transaction(async (tx) => {
      const n = found(
        await tx.notification.findFirst({ where: { id: id.parse(r.params.id), userId: a.id } }),
      );
      const data = n.readAt
        ? n
        : await tx.notification.update({ where: { id: n.id }, data: { readAt: new Date() } });
      await audit(tx, a, 'NOTIFICATION_READ', n.id);
      return data;
    });
  },
);
