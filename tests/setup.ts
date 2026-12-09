process.env.NODE_ENV = 'test';
if (process.env.RUN_INTEGRATION === 'true') {
  require('../scripts/test-database.cjs').assertTestDatabaseUrl(process.env.DATABASE_URL);
} else {
  process.env.DATABASE_URL =
    'postgresql://unused:unused@127.0.0.1:5432/hospital_app_test?schema=hospital&connect_timeout=1';
}
process.env.JWT_ACCESS_SECRET = 'test-access-secret-only-at-least-32-characters';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-only-at-least-32-characters';
