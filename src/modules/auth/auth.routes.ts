import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { endpoint } from '../../utils/http';
import { allRoles } from '../../utils/access';
import { db } from '../../config/database';
import * as service from './auth.service';
import { loginSchema, refreshSchema, passwordSchema } from './auth.validation';
import { signInWithZalo } from './zalo.service';
import { z } from 'zod';
export const authRoutes = Router();
authRoutes.use(
  ['/login', '/refresh', '/zalo'],
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      data: null,
      message: 'Too many authentication attempts',
      meta: { code: 'RATE_LIMITED' },
    },
  }),
);
const route: typeof endpoint = (r, m, p, s, a, h, b, c) =>
  endpoint(r, m, p, s, a, h, b, c, '/auth');
route(
  authRoutes,
  'post',
  '/login',
  'Sign in',
  null,
  async (r) => service.login(r.body.email, r.body.password),
  loginSchema,
);
route(
  authRoutes,
  'post',
  '/refresh',
  'Rotate refresh token',
  null,
  async (r) => service.refresh(r.body.refreshToken),
  refreshSchema,
);
route(authRoutes, 'post', '/logout', 'Revoke all sessions', allRoles, async (_r, a) =>
  service.logout(a),
);
route(authRoutes, 'get', '/me', 'Current account', allRoles, async (_r, a) =>
  db.user.findUnique({ where: { id: a.id }, select: service.publicUser }),
);
route(
  authRoutes,
  'post',
  '/change-password',
  'Change password and revoke sessions',
  allRoles,
  async (r, a) => service.changePassword(a, r.body.currentPassword, r.body.newPassword),
  passwordSchema,
);
route(
  authRoutes,
  'post',
  '/zalo',
  'Verify Zalo access token and issue passwordless session',
  null,
  async (r) => signInWithZalo(r.body.accessToken),
  z
    .object({
      accessToken: z
        .string()
        .min(20)
        .max(4096)
        .regex(/^[^\s\r\n]+$/),
    })
    .strict(),
);
