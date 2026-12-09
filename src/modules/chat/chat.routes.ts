import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authenticate, authorize } from '../../middlewares/auth';
import { assert } from '../../utils/errors';
import { endpoint } from '../../utils/http';
import { getChat, sendTurn, validateNavigation } from './chat-service';
import { turnInput } from './chat.types';

export const chatRoutes = Router();
chatRoutes.use(
  rateLimit({
    windowMs: 60000,
    limit: 40,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      data: null,
      message: 'Too many requests',
      meta: { code: 'RATE_LIMITED' },
    },
  }),
);
chatRoutes.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.headers.authorization !== undefined)
    return authenticate(req, res, (error) => {
      if (error) return next(error);
      if (req.headers['x-patient-id'] === undefined && req.actor) delete req.actor.patientId;
      authorize(['PATIENT'])(req, res, next);
    });
  assert(req.headers['x-patient-id'] === undefined, 401, 'UNAUTHORIZED', 'Login required');
  next();
});
const chatKey = z.uuid({ version: 'v4' });
endpoint(
  chatRoutes,
  'get',
  '/',
  'Get chat conversation',
  null,
  async (req) => getChat(chatKey.parse(req.headers['x-chat-key']), req.actor),
  undefined,
  200,
  '/chat',
);
endpoint(
  chatRoutes,
  'post',
  '/',
  'Send chat text or invoke a chat action',
  null,
  async (req) => sendTurn(chatKey.parse(req.headers['x-chat-key']), req.body, req.actor),
  turnInput,
  200,
  '/chat',
);

const navigationInput = z
  .object({ revision: z.number().int().nonnegative(), actionId: z.uuid() })
  .strict();
endpoint(
  chatRoutes,
  'post',
  '/action',
  'Validate chat navigation or call action',
  null,
  async (req) =>
    validateNavigation(
      chatKey.parse(req.headers['x-chat-key']),
      req.body.revision,
      req.body.actionId,
      req.actor,
    ),
  navigationInput,
  200,
  '/chat',
);
