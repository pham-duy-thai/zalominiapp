const { configureDatabase } = require('./database-env.cjs');
const { assertTestDatabaseUrl } = require('./test-database.cjs');

try {
  configureDatabase();
  const database = assertTestDatabaseUrl(process.env.DATABASE_URL);
  if (
    process.env.MIGRATION_DATABASE_URL &&
    assertTestDatabaseUrl(process.env.MIGRATION_DATABASE_URL).toLowerCase() !==
      database.toLowerCase()
  )
    throw new Error('Staging migration must use the same database.');
  console.info('Staging database configuration accepted.');
} catch {
  console.error('Staging requires a dedicated _test database and schema hospital.');
  process.exitCode = 1;
}
