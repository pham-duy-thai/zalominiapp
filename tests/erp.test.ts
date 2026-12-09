import { afterEach, expect, it, vi } from 'vitest';
import { ErpReader, erpConfig, loadErpConfig } from '../src/integrations/erp';
afterEach(() => vi.unstubAllEnvs());
const view = {
  schema: 'bridge',
  name: 'approved_patients',
  externalId: 'source_id',
  code: 'code',
  fullName: 'full_name',
};
const url = 'sqlserver://localhost:1433;database=erp;user=readonly;password=example';
it('does not open a connection when integration is disabled', async () => {
  const factory = vi.fn();
  const reader = new ErpReader({ enabled: false }, factory);
  expect(reader.status()).toEqual({
    enabled: false,
    patientViewConfigured: false,
    mode: 'READ_ONLY',
  });
  await expect(reader.schema()).rejects.toMatchObject({ code: 'ERP_NOT_CONFIGURED' });
  expect(factory).not.toHaveBeenCalled();
});
it('rejects SQL fragments in every configured identifier', () => {
  for (const key of Object.keys(view))
    expect(
      erpConfig.safeParse({
        enabled: true,
        url,
        patientView: { ...view, [key]: 'x]; DROP TABLE patients;--' },
      }).success,
    ).toBe(false);
});
it('requires an explicitly configured existing view', async () => {
  const query = vi.fn().mockResolvedValue([]);
  const factory = () => ({ $queryRaw: query, $disconnect: vi.fn() }) as any;
  await expect(
    new ErpReader({ enabled: true, url }, factory).patients('', 0, 20),
  ).rejects.toMatchObject({ code: 'ERP_MAPPING_REQUIRED' });
  expect(query).not.toHaveBeenCalled();
  await expect(
    new ErpReader({ enabled: true, url, patientView: view }, factory).patients('', 0, 20),
  ).rejects.toMatchObject({ code: 'ERP_MAPPING_REQUIRED' });
  expect(query).toHaveBeenCalledTimes(1);
});
it('binds search text and pagination while quoting approved identifiers', async () => {
  const query = vi
    .fn()
    .mockResolvedValueOnce([{ name: view.name }])
    .mockResolvedValueOnce([{ externalId: 'erp-1', code: 'MA1', fullName: 'Example' }])
    .mockResolvedValueOnce([{ total: 1 }]);
  const factory = () => ({ $queryRaw: query, $disconnect: vi.fn() }) as any;
  const reader = new ErpReader({ enabled: true, url, patientView: view }, factory);
  const search = "%' OR 1=1 --";
  expect(await reader.patients(search, 20, 20)).toMatchObject({
    total: 1,
    rows: [{ externalId: 'erp-1' }],
  });
  const sql = query.mock.calls[1][0];
  expect(sql.strings.join('')).toContain('[bridge].[approved_patients]');
  expect(sql.strings.join('')).not.toContain(search);
  expect(sql.values).toContain("%~%' OR 1=1 --%");
  expect(sql.values.slice(-2)).toEqual([20, 20]);
  expect(sql.strings.join('')).not.toMatch(/INSERT|UPDATE|DELETE|EXECUTE/);
});
it('does not expose the ERP connection string in configuration errors', () => {
  vi.stubEnv('ERP_ENABLED', 'true');
  vi.stubEnv('ERP_DATABASE_URL', 'secret-invalid-connection');
  expect(() => loadErpConfig()).toThrow('Invalid ERP configuration');
  try {
    loadErpConfig();
  } catch (e) {
    expect(String(e)).not.toContain('secret-invalid-connection');
  }
});
