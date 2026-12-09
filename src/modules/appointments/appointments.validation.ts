import { z } from 'zod';
import { dateTime, id } from '../../utils/http';
export const booking = z
  .object({
    patientId: id,
    scheduleId: id,
    specialtyId: id,
    startsAt: dateTime,
    reason: z.string().max(500).optional(),
  })
  .strict();
export const statusChange = z
  .object({ status: z.enum(['CONFIRMED', 'COMPLETED', 'CANCELLED']) })
  .strict();
