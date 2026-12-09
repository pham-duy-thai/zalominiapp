import { expect, it } from 'vitest';
const { assertTestDatabaseUrl } = require('../scripts/test-database.cjs');
const url = 'postgresql://test:pass@localhost:5432/hospital_app_test?schema=hospital';
it('accepts only a dedicated PostgreSQL test database in the hospital schema', () => {
  expect(assertTestDatabaseUrl(url)).toBe('hospital_app_test');
  for (const invalid of [
    url.replace('hospital_app_test', 'minh_an_miniapp'),
    url + '&schema=dbo',
    url.replace('postgresql:', 'sqlserver:'),
    url.replace('hospital_app_test', 'chamcong'),
  ]) {
    expect(() => assertTestDatabaseUrl(invalid)).toThrow();
  }
});
