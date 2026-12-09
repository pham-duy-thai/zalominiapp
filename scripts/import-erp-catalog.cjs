// Preview by default. Source queries only read catalog columns from chamcong.
const { createInterface } = require('node:readline/promises');
const { PrismaClient } = require('@prisma/client');
const { PrismaClient: SqlServerClient } = require('@minh-an/erp-client');
const { configureDatabase } = require('./database-env.cjs');
const { assertApplicationDatabase } = require('./application-database.cjs');
const { databaseProperties } = require('./test-database.cjs');

async function main() {
  configureDatabase();
  if (assertApplicationDatabase(process.env.DATABASE_URL) !== 'minh_an_miniapp') {
    throw new Error('The destination must be minh_an_miniapp.');
  }
  const sourceUrl = process.env.ERP_DATABASE_URL;
  if (databaseProperties(sourceUrl).get('database')?.toLowerCase() !== 'chamcong') {
    throw new Error('ERP_DATABASE_URL must target chamcong with a SELECT-only account.');
  }
  const source = new SqlServerClient({ datasourceUrl: sourceUrl });
  const target = new PrismaClient();
  try {
    const [hospital] = await source.$queryRaw`
      SELECT name, address, phone, email, workingHours
      FROM [hospital].[hospital_info] WHERE id = 1`;
    const specialties = await source.$queryRaw`
      SELECT name, description FROM [hospital].[specialties] WHERE active = 1 ORDER BY name`;
    const contactReady =
      !!hospital &&
      Object.values(hospital).every(
        (value) => typeof value === 'string' && value.trim().length > 0,
      );
    console.log(
      `Source: ${contactReady ? 1 : 0} complete hospital contact record, ${specialties.length} active specialties.`,
    );
    if (!process.argv.includes('--apply')) return;

    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    const confirmation = await terminal.question(
      'Confirm the source is operational data by typing IMPORT: ',
    );
    terminal.close();
    if (confirmation !== 'IMPORT') return;

    const result = await target.$transaction(async (tx) => {
      const data = specialties.map(({ name, description }) => ({ name, description }));
      const count = data.length
        ? (await tx.specialty.createMany({ data, skipDuplicates: true })).count
        : 0;
      const contacts = contactReady
        ? (
            await tx.hospitalInfo.createMany({
              data: [{ id: 1, ...hospital }],
              skipDuplicates: true,
            })
          ).count
        : 0;
      return { contacts, count };
    });
    console.log(
      `Imported ${result.contacts} hospital contact record and ${result.count} new specialties.`,
    );
  } finally {
    await Promise.allSettled([source.$disconnect(), target.$disconnect()]);
  }
}

main().catch((error) => {
  console.error(
    `Import failed (${error.code || 'configuration or connection error'}). Verify the SELECT-only credentials, source schema, and PostgreSQL access.`,
  );
  process.exitCode = 1;
});
