const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const request = require('supertest');
const { configureDatabase } = require('./database-env.cjs');
const { assertApplicationDatabase } = require('./application-database.cjs');
async function main() {
  let appRoot = path.resolve(__dirname, '..');
  const releaseMode = process.argv.includes('--release');
  if (releaseMode) {
    require('dotenv').config({
      path: path.join(appRoot, '.local/deploy/backend.env'),
      override: true,
      quiet: true,
    });
    const release = JSON.parse(
      fs.readFileSync(path.join(appRoot, '.local/releases/latest.json'), 'utf8'),
    );
    appRoot = release.backendDirectory;
  }
  configureDatabase();
  if (assertApplicationDatabase(process.env.DATABASE_URL) !== 'minh_an_miniapp')
    throw new Error('Wrong database');
  const { createApp } = require(path.join(appRoot, 'dist/app'));
  const { db } = require(path.join(appRoot, 'dist/config/database'));
  const app = createApp();
  try {
    const [permissions] = await db.$queryRaw`SELECT current_database() AS name,
      has_schema_privilege(current_user, 'hospital', 'CREATE') AS can_create,
      has_table_privilege(current_user, 'hospital._prisma_migrations', 'UPDATE') AS can_edit_migrations`;
    if (
      permissions.name !== 'minh_an_miniapp' ||
      permissions.can_create ||
      permissions.can_edit_migrations
    )
      throw new Error('Isolation check failed');
    console.log('Verified dedicated PostgreSQL database and restricted runtime role.');
    const credentials = fs.readFileSync(
      path.join(__dirname, '..', '.local', 'admin-access.txt'),
      'utf8',
    );
    const email = credentials.match(/^Email: (.+)$/m)?.[1];
    const password = credentials.match(/^Password: (.+)$/m)?.[1];
    if (!email || !password) throw new Error('Missing local admin credentials');
    const ready = await request(app).get('/ready');
    if (ready.status !== 200) throw new Error('Database readiness check failed');
    if (releaseMode && (await request(app).get('/admin/')).status !== 200)
      throw new Error('Release admin page is unavailable');
    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    if (login.status !== 200 || !login.body.data?.accessToken)
      throw new Error('Admin login failed');
    const token = login.body.data.accessToken;
    try {
      for (const endpoint of [
        '/auth/me',
        '/admin/overview',
        '/users',
        '/admin/feedback',
        '/admin/erp/status',
      ]) {
        const result = await request(app)
          .get('/api/v1' + endpoint)
          .auth(token, { type: 'bearer' });
        if (result.status !== 200) throw new Error('Authenticated API verification failed');
        if (endpoint === '/auth/me' && result.body.data?.role !== 'ADMIN')
          throw new Error('Admin role mismatch');
        if (endpoint === '/admin/erp/status' && result.body.data?.enabled !== false)
          throw new Error('Unexpected ERP connection');
      }
      console.log(
        'Verified readiness, real admin login, overview, account list, feedback report and disabled ERP integration.',
      );
    } finally {
      await db.refreshSession.updateMany({
        where: {
          tokenHash: crypto.createHash('sha256').update(login.body.data.refreshToken).digest('hex'),
        },
        data: { revokedAt: new Date() },
      });
    }
  } finally {
    await db.$disconnect();
  }
}
main().catch(() => {
  console.error(
    'Application isolation verification failed; credentials and response payloads are not logged.',
  );
  process.exitCode = 1;
});
