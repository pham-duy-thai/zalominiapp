const { spawnSync } = require('node:child_process');
const { configureDatabase } = require('./database-env.cjs');
try {
  const offline =
    ['generate', 'validate'].includes(process.argv[2]) ||
    (process.argv[2] === 'migrate' &&
      process.argv[3] === 'diff' &&
      process.argv.includes('--from-empty'));
  if (offline)
    process.env.DATABASE_URL =
      'postgresql://unused:unused@localhost:5432/codegen_only?schema=hospital';
  if (!offline && ['migrate', 'db'].includes(process.argv[2]) && process.env.MIGRATION_DATABASE_URL)
    process.env.DATABASE_URL = process.env.MIGRATION_DATABASE_URL;
  configureDatabase();
  if (!offline && ['migrate', 'db'].includes(process.argv[2]))
    require('./application-database.cjs').assertApplicationDatabase(process.env.DATABASE_URL);
  const cli = require('node:path').join(
    require.resolve('prisma/package.json'),
    '..',
    'build',
    'index.js',
  );
  const run = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: process.env,
  });
  process.exit(run.status ?? 1);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
