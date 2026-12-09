import 'dotenv/config';
import { z } from 'zod';
require('../../scripts/database-env.cjs').configureDatabase();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('127.0.0.1'),
  TRUST_PROXY: z.enum(['false', 'loopback']).default('false'),
  DATABASE_URL: z.string().startsWith('postgresql://'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  CORS_ORIGINS: z.string().default('http://localhost:3001,http://127.0.0.1:3001'),
  ALLOW_DEMO_SEED: z.enum(['true', 'false']).default('false'),
  CHAT_AI_PROVIDER: z.enum(['off', 'gemini', 'openai']).default('off'),
  CHAT_AI_KEY: z.string().optional(),
  CHAT_AI_MODEL: z.string().optional(),
  ZALO_MINI_APP_ID: z
    .string()
    .regex(/^\d{15,22}$/)
    .default('3491350673285432173'),
});
export const env = schema.parse(process.env);
if (env.CHAT_AI_PROVIDER !== 'off' && (!env.CHAT_AI_KEY?.trim() || !env.CHAT_AI_MODEL?.trim()))
  throw new Error('Configure CHAT_AI_KEY and CHAT_AI_MODEL for the selected provider');
if (env.NODE_ENV === 'production') {
  const origins = env.CORS_ORIGINS.split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (env.ALLOW_DEMO_SEED === 'true')
    throw new Error('ALLOW_DEMO_SEED must be false in production');
  if (origins.some((origin) => !origin.startsWith('https://')))
    throw new Error('Production CORS_ORIGINS must contain HTTPS origins only');
  if (env.JWT_ACCESS_SECRET === 'replace-with-random-access-secret-at-least-32-characters')
    throw new Error('Replace the production JWT access secret');
  if (env.JWT_REFRESH_SECRET === 'replace-with-different-random-refresh-secret-32-characters')
    throw new Error('Replace the production JWT refresh secret');
}
require('../../scripts/application-database.cjs').assertApplicationDatabase(env.DATABASE_URL);
if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) throw new Error('JWT secrets must differ');
