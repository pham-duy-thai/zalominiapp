import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminApp } from '../src/admin/main';
import { adminApi } from '../src/admin/api';
afterEach(() => vi.restoreAllMocks());
const result = (data: unknown) => ({ success: true, data, message: 'OK', meta: null });
it('rejects patient accounts at the staff login', async () => {
  vi.spyOn(adminApi, 'publicRequest').mockResolvedValue(
    result({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 }),
  );
  vi.spyOn(adminApi, 'request').mockResolvedValue(
    result({ id: 'p', email: 'patient@example.com', role: 'PATIENT' }),
  );
  const tokens = vi.spyOn(adminApi, 'setTokens');
  render(<AdminApp />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'patient@example.com');
  await user.type(screen.getByLabelText('Mật khẩu'), 'password');
  await user.click(screen.getByRole('button', { name: 'Đăng nhập quản trị' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Chỉ quản trị viên và nhân viên');
  expect(tokens).toHaveBeenLastCalledWith(null);
});
it('lets staff read the dashboard and submit a notification without admin menus', async () => {
  vi.spyOn(adminApi, 'publicRequest').mockResolvedValue(
    result({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 }),
  );
  const request = vi.spyOn(adminApi, 'request').mockImplementation(async (path) => {
    if (path === '/auth/me')
      return result({ id: 'staff', email: 'staff@example.com', role: 'STAFF' }) as any;
    if (path.startsWith('/admin/overview'))
      return result({ patients: 12, pending: 2, unpaid: 3, feedback: 5 }) as any;
    if (path.startsWith('/patients'))
      return result([{ id: 'patient-id', fullName: 'Nguyễn An', code: 'MA001' }]) as any;
    if (path === '/admin/notifications') return result({ recipients: 1 }) as any;
    if (path === '/auth/change-password') return result(null) as any;
    return { ...result([]), meta: { total: 0 } } as any;
  });
  render(<AdminApp />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'staff@example.com');
  await user.type(screen.getByLabelText('Mật khẩu'), 'password');
  await user.click(screen.getByRole('button', { name: 'Đăng nhập quản trị' }));
  expect(await screen.findByText('12')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Tài khoản & phân quyền' })).not.toBeInTheDocument();
  await user.click(screen.getAllByRole('button', { name: 'Thông báo Mini App' })[0]);
  await user.click(screen.getByRole('button', { name: 'Thêm mới' }));
  await screen.findByRole('option', { name: /Nguyễn An/ });
  await user.selectOptions(screen.getByRole('combobox'), 'patient-id');
  await user.type(screen.getByLabelText('Tiêu đề'), 'Nhắc lịch');
  await user.type(screen.getByLabelText('Nội dung'), 'Bạn có lịch khám ngày mai');
  await user.click(screen.getByRole('button', { name: 'Lưu' }));
  expect(
    await screen.findByText('Đã gửi thông báo trong Mini App đến 1 tài khoản.'),
  ).toBeInTheDocument();
  expect(request).toHaveBeenCalledWith(
    '/admin/notifications',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        patientId: 'patient-id',
        title: 'Nhắc lịch',
        body: 'Bạn có lịch khám ngày mai',
      }),
    }),
  );
  await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
  await user.type(screen.getByLabelText('Mật khẩu hiện tại'), 'password');
  await user.type(
    screen.getByLabelText('Mật khẩu mới (ít nhất 12 ký tự)'),
    'Updated-Password-2026',
  );
  await user.click(screen.getByRole('button', { name: 'Lưu' }));
  expect(await screen.findByText('Đã đổi mật khẩu. Vui lòng đăng nhập lại.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Đăng nhập quản trị' })).toBeInTheDocument();
});
