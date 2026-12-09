import { z } from 'zod';
export const patientFields = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    dateOfBirth: z.iso
      .date()
      .refine(
        (v) => v <= new Date().toISOString().slice(0, 10),
        'Date of birth cannot be in the future',
      ),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
    phone: z
      .string()
      .regex(/^\+?[0-9]{8,15}$/)
      .nullable()
      .optional(),
    address: z.string().max(255).nullable().optional(),
  })
  .strict();
export const createPatient = patientFields.extend({
  code: z.string().regex(/^[A-Za-z0-9-]{1,40}$/),
  userId: z.uuid().optional(),
});
export const updatePatient = patientFields
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'At least one field required');
