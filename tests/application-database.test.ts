import { expect, it } from 'vitest';
const { assertApplicationDatabase } = require('../scripts/application-database.cjs');
const url = (db: string) => `postgresql://app:abc%3Bdb%3Dfake@localhost:5432/${db}?schema=hospital`;
it('blocks application writes and startup against ERP databases', () => {
  for (const name of ['chamcong', 'ChamCong', 'erp', 'master'])
    expect(() => assertApplicationDatabase(url(name))).toThrow('ERP databases are blocked');
});
it('accepts only the dedicated app database or isolated test databases', () => {
  expect(assertApplicationDatabase(url('minh_an_miniapp'))).toBe('minh_an_miniapp');
  expect(assertApplicationDatabase(url('hospital_app_test'))).toBe('hospital_app_test');
  expect(() => assertApplicationDatabase(url('minh_an_miniapp') + '&schema=dbo')).toThrow();
  expect(() =>
    assertApplicationDatabase(url('minh_an_miniapp').replace('schema=hospital', 'schema=dbo')),
  ).toThrow();
});
