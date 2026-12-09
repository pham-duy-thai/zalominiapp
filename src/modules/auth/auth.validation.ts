import { z } from 'zod';
import { passwordValue } from '../../utils/validation';
export const loginSchema = z
  .object({
    email: z
      .email()
      .max(191)
      .transform((s) => s.toLowerCase()),
    password: passwordValue,
  })
  .strict();
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(2000) }).strict();
export const passwordSchema = z
  .object({
    currentPassword: passwordValue,
    newPassword: passwordValue.refine(
      (v) => v.length >= 12,
      'Password must have at least 12 characters',
    ),
  })
  .strict();
