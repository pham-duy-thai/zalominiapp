import { Router } from 'express';
import { transaction } from '../../config/database';
import { audit, selectedPatientScope } from '../../utils/access';
import { found } from '../../utils/errors';
import { endpoint } from '../../utils/http';
import { createFeedback } from './feedback.validation';

export const feedbackRoutes = Router();
endpoint(
  feedbackRoutes,
  'post',
  '/',
  'Submit satisfaction feedback',
  ['PATIENT'],
  async (r, actor) =>
    transaction(async (tx) => {
      const patient = found(await tx.patient.findFirst({ where: selectedPatientScope(actor) }));
      const feedback = await tx.satisfactionFeedback.create({
        data: {
          userId: actor.id,
          patientId: patient.id,
          rating: r.body.rating,
          comment: r.body.comment,
        },
        select: { id: true, createdAt: true },
      });
      await audit(tx, actor, 'SATISFACTION_FEEDBACK_CREATE', feedback.id);
      return feedback;
    }),
  createFeedback,
  201,
  '/feedback',
);
