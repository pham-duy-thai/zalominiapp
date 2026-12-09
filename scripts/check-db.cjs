const { configureDatabase } = require('./database-env.cjs');
const { PrismaClient } = require('@prisma/client');
async function main() {
  configureDatabase();
  require('./application-database.cjs').assertApplicationDatabase(process.env.DATABASE_URL);
  const db = new PrismaClient({ log: [] });
  try {
    await db.$queryRaw`SELECT 1 AS connected`;
    const schema =
      await db.$queryRaw`SELECT schema_name AS name FROM information_schema.schemata WHERE schema_name = 'hospital'`;
    if (schema.length !== 1) throw new Error('Hospital schema is unavailable.');
    await db.$queryRaw`SELECT id FROM hospital.hospital_info LIMIT 0`;
    console.info('PostgreSQL connection and hospital schema are ready.');
  } catch (error) {
    console.error(
      `Database check failed (${error.code ?? 'connection error'}). Check DATABASE_URL, PostgreSQL listener, migrations and grants. Credentials are not logged.`,
    );
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
