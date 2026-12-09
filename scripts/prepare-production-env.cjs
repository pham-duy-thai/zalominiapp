const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dotenv = require('dotenv');
const { configureDatabase } = require('./database-env.cjs');
const { assertApplicationDatabase } = require('./application-database.cjs');
function encode(key, value) {
  for (const quote of ["'", '`', '"']) {
    const text = `${quote}${value}${quote}`;
    if (dotenv.parse(`${key}=${text}`)[key] === value) return `${key}=${text}`;
  }
  throw new Error('Cannot encode configuration');
}
function main() {
  configureDatabase();
  if (assertApplicationDatabase(process.env.DATABASE_URL) !== 'minh_an_miniapp')
    throw new Error('Wrong database');
  const directory = path.resolve(__dirname, '../.local/deploy');
  fs.mkdirSync(directory, { recursive: true });
  const filename = path.join(directory, 'backend.env');
  if (fs.existsSync(filename)) {
    console.log('Private production configuration already exists. Kept existing values.');
    return;
  }
  const values = {
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: '3000',
    TRUST_PROXY: 'loopback',
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_ACCESS_SECRET: crypto.randomBytes(48).toString('base64url'),
    JWT_REFRESH_SECRET: crypto.randomBytes(48).toString('base64url'),
    ZALO_MINI_APP_ID: '3491350673285432173',
    CORS_ORIGINS: 'https://h5.zdn.vn,https://benhvienminhan.com',
    ALLOW_DEMO_SEED: 'false',
    ERP_ENABLED: 'false',
  };
  fs.writeFileSync(
    filename,
    Object.entries(values)
      .map(([key, value]) => encode(key, value))
      .join('\n') + '\n',
    { mode: 0o600 },
  );
  console.log(
    'Prepared .local/deploy/backend.env with the dedicated runtime DB connection and new production JWT secrets.',
  );
  console.log(
    'Copy privately to the backend release as .env. SQL connection options match the locally verified connection; verify SQL TLS compatibility on the target host.',
  );
}
try {
  main();
} catch {
  console.error('Cannot prepare private production configuration. No credentials logged.');
  process.exitCode = 1;
}
