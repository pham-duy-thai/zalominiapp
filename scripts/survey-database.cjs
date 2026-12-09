// Read metadata only from the currently configured database. Never migrate/seed.
const { PrismaClient } = require('@minh-an/erp-client');
async function main() {
  require('dotenv').config({ quiet: true });
  if (!process.env.ERP_DATABASE_URL?.startsWith('sqlserver://'))
    throw new Error('Configure the SELECT-only ERP_DATABASE_URL first.');
  const client = new PrismaClient({ log: [] });
  try {
    const objects = await client.$queryRaw`
      SELECT TABLE_SCHEMA AS schemaName, TABLE_NAME AS objectName, TABLE_TYPE AS objectType
      FROM INFORMATION_SCHEMA.TABLES
      ORDER BY TABLE_SCHEMA, TABLE_NAME`;
    const candidateColumns = await client.$queryRaw`
      SELECT TABLE_SCHEMA AS schemaName, TABLE_NAME AS objectName,
             COLUMN_NAME AS columnName, DATA_TYPE AS dataType
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA <> 'hospital' AND
        (TABLE_NAME LIKE '%patient%' OR TABLE_NAME LIKE '%benh%' OR
         TABLE_NAME LIKE '%customer%' OR TABLE_NAME LIKE '%satisf%' OR
         TABLE_NAME LIKE '%hailong%' OR TABLE_NAME IN ('appointments', 'Ehc_henxn', 'Hopitals'))
      ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`;
    console.log(
      JSON.stringify(
        {
          objects: objects.map((o) => `${o.schemaName}.${o.objectName} (${o.objectType})`),
          candidateColumns: candidateColumns.map(
            (c) => `${c.schemaName}.${c.objectName}.${c.columnName}: ${c.dataType}`,
          ),
        },
        null,
        2,
      ),
    );
  } finally {
    await client.$disconnect();
  }
}
main().catch(() => {
  console.error('Cannot read database metadata. Check connection and metadata permissions.');
  process.exitCode = 1;
});
