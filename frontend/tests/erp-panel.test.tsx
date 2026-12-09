import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ErpPanel } from '../src/admin/erp-panel';
import { adminApi } from '../src/admin/api';
afterEach(() => vi.restoreAllMocks());
it('disables inspection until the ERP connection is configured', () => {
  render(<ErpPanel status={{ enabled: false, patientViewConfigured: false, mode: 'READ_ONLY' }} />);
  expect(screen.getByRole('button', { name: 'Kiểm tra kết nối & xem cấu trúc' })).toBeDisabled();
});
it('inspects metadata only after an explicit click', async () => {
  const request = vi.spyOn(adminApi, 'request').mockResolvedValue({
    success: true,
    data: [
      {
        schemaName: 'bridge',
        objectName: 'patients_view',
        objectType: 'VIEW',
        columnName: 'source_id',
        dataType: 'nvarchar',
        nullable: 'NO',
      },
    ],
    message: 'OK',
    meta: null,
  });
  render(<ErpPanel status={{ enabled: true, patientViewConfigured: true, mode: 'READ_ONLY' }} />);
  expect(request).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Kiểm tra kết nối & xem cấu trúc' }));
  expect(await screen.findByText('patients_view')).toBeInTheDocument();
  expect(request).toHaveBeenCalledWith('/admin/erp/schema');
  expect(request).toHaveBeenCalledTimes(1);
});
