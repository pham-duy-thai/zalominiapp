import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Role } from '../utils/types';
import { db } from '../config/database';
import { env } from '../config/env';
import { ApiError, assert } from '../utils/errors';
import { permit, patientScope } from '../utils/access';
import { z } from 'zod';
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  assert(token, 401, 'UNAUTHORIZED', 'Bearer token required');
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: 'hospital-api',
      audience: 'hospital-client',
    }) as jwt.JwtPayload;
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired access token');
  }
  const user = await db.user.findUnique({
    where: { id: payload.sub },
    include: { patient: { select: { id: true } }, doctor: { select: { id: true } } },
  });
  assert(
    user?.active && user.tokenVersion === payload.version,
    401,
    'INVALID_TOKEN',
    'Session revoked',
  );
  assert(
    ['ADMIN', 'STAFF', 'DOCTOR', 'PATIENT'].includes(user.role),
    401,
    'INVALID_TOKEN',
    'Invalid account role',
  );
  req.actor = {
    id: user.id,
    role: user.role as Role,
    patientId: user.patient?.id,
    doctorId: user.doctor?.id,
  };
  if (user.role === 'PATIENT' && req.headers['x-patient-id'] !== undefined) {
    const patientId = z.uuid().parse(req.headers['x-patient-id']);
    const patient = await db.patient.findFirst({
      where: { AND: [{ id: patientId }, patientScope(req.actor)] },
      select: { id: true },
    });
    assert(
      patient,
      403,
      'ACTIVE_PATIENT_FORBIDDEN',
      'Patient profile is not linked or has been revoked',
    );
    req.actor.patientId = patient.id;
  }
  next();
}
export function authorize(roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    permit(req.actor!, roles);
    next();
  };
}
