import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const url = process.env.TEST_DATABASE_URL;
const { assertTestDatabaseUrl } = require('./test-database.cjs');
try {
  assertTestDatabaseUrl(url);
} catch {
  console.error(
    'Set TEST_DATABASE_URL to a dedicated PostgreSQL database ending in _test, schema=hospital, without duplicate properties. Integration tests never use chamcong.',
  );
  process.exit(1);
}
const env = {
  ...process.env,
  MIGRATION_DATABASE_URL: url,
  NODE_ENV: 'test',
  DATABASE_URL: url,
  RUN_INTEGRATION: 'true',
};
for (const [file, args] of [
  [path.join(import.meta.dirname, 'migrate.cjs'), []],
  [
    path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs'),
    ['run', 'tests/integration'],
  ],
]) {
  const run = spawnSync(process.execPath, [file, ...args], { stdio: 'inherit', env });
  if (run.status !== 0) process.exit(run.status ?? 1);
}
