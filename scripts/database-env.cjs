require('dotenv').config({ quiet: true });
function createDatabaseUrl(databaseName = process.env.DB_NAME) {
  const e = process.env;
  if (!e.DB_PASSWORD)
    throw new Error('DB_PASSWORD is empty. Fill it in .env before using the database.');
  const quote = (value) => `{${String(value).replaceAll('}', '}}')}}`;
  if (!/^[a-zA-Z0-9_.-]+$/.test(e.DB_SERVER || '')) throw new Error('Invalid DB_SERVER');
  const port = Number(e.DB_PORT || 1433);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid DB_PORT');
  return `sqlserver://${e.DB_SERVER}:${port};database=${quote(databaseName)};user=${quote(e.DB_USER)};password=${quote(e.DB_PASSWORD)};encrypt=${e.DB_ENCRYPT === 'false' ? 'false' : 'true'};trustServerCertificate=${e.DB_TRUST_SERVER_CERTIFICATE === 'true' ? 'true' : 'false'};schema=hospital`;
}
function configureDatabase() {
  if (!process.env.DATABASE_URL?.startsWith('postgresql://'))
    throw new Error('Set DATABASE_URL to the dedicated PostgreSQL database URL.');
}
module.exports = { configureDatabase, createDatabaseUrl };
