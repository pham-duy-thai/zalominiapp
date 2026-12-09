import { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { ApiError } from '../utils/errors';
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  let status = 500,
    code = 'INTERNAL_ERROR',
    message = 'An internal error occurred';
  if (error instanceof ApiError) {
    status = error.status;
    code = error.code;
    message = error.message;
  } else if (error instanceof ZodError) {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  } else if (error instanceof SyntaxError && 'body' in error) {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON';
  } else if (error?.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Payload too large';
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (['P2002', 'P2034'].includes(error.code)) {
      status = 409;
      code = 'CONFLICT';
      message = 'Resource conflicts with existing data';
    }
    if (['P2003', 'P2025'].includes(error.code)) {
      status = 404;
      code = 'NOT_FOUND';
      message = 'Related resource not found';
    }
  }
  res.status(status).json({ success: false, data: null, message, meta: { code } });
};
