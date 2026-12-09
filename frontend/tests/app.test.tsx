import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/app';
import { api, ApiError } from '../src/lib/api';
import { getAccessToken, scanQRCode } from 'zmp-sdk/apis';
vi.mock('zmp-sdk/apis', () => ({
  getAccessToken: vi.fn(),
  openPhone: vi.fn(),
  scanQRCode: vi.fn(),
}));
const future = new Date(Date.now() + 3 * 86400000).toISOString();
const patient = {
  id: 'patient-1',
  fullName: 'Bệnh nhân thử nghiệm',
  code: 'TEST-P001',
  dateOfBirth: '1990-01-01T00:00:00.000Z',
  gender: 'OTHER',
  phone: null,
  address: null,
};
const specialty = { id: 'specialty-1', name: 'Nội tổng quát', description: null };
const doctor = {
  id: 'doctor-1',
  fullName: 'Bác sĩ thử nghiệm',
  specialtyId: 'specialty-1',
  biography: null,
};
const schedule = {
  id: 'schedule-1',
  doctorId: doctor.id,
  startsAt: future,
  endsAt: future,
  room: 'TEST-1',
  slotMinutes: 30,
  capacity: 1,
  doctor,
};
const appointment = {
  id: 'appointment-1',
  startsAt: future,
  status: 'CONFIRMED',
  reason: 'Khám thử nghiệm',
  schedule,
};
const invoice = {
  id: 'invoice-1',
  code: 'TEST-INV',
  total: '150000.00',
  status: 'UNPAID',
  createdAt: future,
  items: [{ id: 'item-1', description: 'Dịch vụ thử nghiệm', quantity: 1, unitPrice: '150000.00' }],
  payments: [],
};
const envelope = (data: unknown, total?: number) => ({
  success: true,
  data,
  message: 'OK',
  meta: total === undefined ? null : { total, page: 1, limit: 10 },
});
let request: MockInstance<typeof api.request>;
beforeEach(() => {
  window.location.hash = '#/';
  api.setTokens(null);
  vi.mocked(getAccessToken).mockResolvedValue('verified-test-access-token');
  vi.spyOn(api, 'publicRequest').mockImplementation(async (path) => {
    if (path === '/hospital')
      return envelope({
        name: 'Bệnh viện thử nghiệm',
        address: 'Địa chỉ thử nghiệm',
        phone: '0000000000',
        email: 'test@demo.invalid',
        workingHours: '07:00–17:00',
      }) as never;
    if (path === '/auth/zalo')
      return envelope({
        accessToken: 'test-access',
        refreshToken: 'test-refresh',
        expiresIn: 900,
        user: { id: 'user-1', email: null, role: 'PATIENT' },
        patients: [patient],
      }) as never;
    throw new Error('Unexpected public test endpoint');
  });
  request = vi.spyOn(api, 'request').mockImplementation(async (path) => {
    if (path === '/patient-links') return envelope([patient]) as never;
    if (path === '/auth/me')
      return envelope({ id: 'user-1', email: 'patient@demo.invalid', role: 'PATIENT' }) as never;
    if (path === '/patients/me') return envelope(patient) as never;
    if (path.startsWith('/specialties')) return envelope([specialty], 1) as never;
    if (path.startsWith('/doctors?')) return envelope([doctor], 1) as never;
    if (path.endsWith('/slots')) return envelope([{ startsAt: future, remaining: 1 }]) as never;
    if (path.includes('/schedules')) return envelope([schedule]) as never;
    if (path === '/appointments') return envelope(appointment) as never;
    if (path.startsWith('/appointments?')) return envelope([appointment], 1) as never;
    if (path.startsWith('/appointments/'))
      return envelope({ ...appointment, status: 'CANCELLED' }) as never;
    if (path === '/invoices/invoice-1') return envelope(invoice) as never;
    if (path.startsWith('/invoices?')) return envelope([invoice], 1) as never;
    if (path === '/payments/mock')
      return envelope({ id: 'payment-1', status: 'SUCCEEDED', amount: '150000' }) as never;
    if (path.startsWith('/notifications')) return envelope([], 0) as never;
    throw new Error(`Unexpected test endpoint: ${path}`);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  api.setTokens(null);
});
async function signIn(path: string) {
  window.location.hash = `#${path}`;
  render(<App />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Bệnh nhân thử nghiệm/ }));
  return user;
}
describe('Zalo Mini App patient screens', () => {
  it('scans a hospital link code and sends only that proof after user confirmation', async () => {
    const code = `MA-${'a'.repeat(43)}`;
    vi.mocked(scanQRCode).mockResolvedValue({ content: code });
    const base = request.getMockImplementation()!;
    request.mockImplementation(async <T,>(path: string, options?: RequestInit) =>
      path === '/patient-links' && options?.method === 'POST'
        ? (envelope(patient) as never)
        : (base(path, options) as never),
    );
    window.location.hash = '#/profiles/link';
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'Liên kết hồ sơ bệnh nhân' }));
    await user.click(await screen.findByRole('button', { name: 'Quét QR liên kết' }));
    expect(await screen.findByLabelText('Mã liên kết do bệnh viện cấp')).toHaveValue(code);
    expect(
      request.mock.calls.some(
        ([path, options]) => path === '/patient-links' && options?.method === 'POST',
      ),
    ).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Liên kết hồ sơ' }));
    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([path, options]) => path === '/patient-links' && options?.method === 'POST',
        ),
      ).toBe(true),
    );
    const call = request.mock.calls.find(
      ([path, options]) => path === '/patient-links' && options?.method === 'POST',
    )!;
    expect(JSON.parse(call[1]!.body as string)).toEqual({ linkCode: code });
  });
  it('offers linking when the verified Zalo account has no patient profiles', async () => {
    vi.mocked(api.publicRequest).mockResolvedValueOnce(
      envelope({
        accessToken: 'test',
        refreshToken: 'refresh',
        expiresIn: 900,
        user: { id: 'empty', email: null, role: 'PATIENT' },
        patients: [],
      }) as never,
    );
    const base = request.getMockImplementation()!;
    request.mockImplementation(async <T,>(path: string, options?: RequestInit) =>
      path === '/patient-links' ? (envelope([]) as never) : (base(path, options) as never),
    );
    render(<App />);
    expect(await screen.findByText('Bạn chưa có hồ sơ liên kết')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Liên kết hồ sơ bệnh nhân/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Mật khẩu')).not.toBeInTheDocument();
  });
  it('does not create an app session when the SDK cannot return real credentials', async () => {
    window.location.hash = '#/login';
    vi.mocked(getAccessToken).mockRejectedValueOnce(new Error('Simulator has no real token'));
    render(<App />);
    expect(await screen.findByText(/Chưa lấy được phiên xác thực Zalo/)).toBeInTheDocument();
    expect(vi.mocked(api.publicRequest).mock.calls.some(([path]) => path === '/auth/zalo')).toBe(
      false,
    );
  });
  it('uses the Zalo /zapps/AppID base path inside the native host', async () => {
    const original = window.location.href;
    window.APP_ID = '3491350673285432173';
    window.history.replaceState({}, '', '/zapps/3491350673285432173/?env=DEVELOPMENT');
    try {
      const rendered = render(<App />);
      await userEvent
        .setup()
        .click(await screen.findByRole('button', { name: /Bệnh nhân thử nghiệm/ }));
      expect(await screen.findByRole('link', { name: 'Đặt lịch khám' })).toHaveAttribute(
        'href',
        '/zapps/3491350673285432173/booking',
      );
      rendered.unmount();
    } finally {
      window.APP_ID = '';
      window.history.replaceState({}, '', original);
    }
  });
  it('shows mobile services and five navigation destinations', async () => {
    await signIn('/');
    expect(await screen.findByText('Hôm nay bạn thấy thế nào?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đặt lịch khám' })).toHaveAttribute(
      'href',
      '#/booking',
    );
    for (const name of ['Trang chủ', 'Lịch khám', 'Hồ sơ', 'Thông báo', 'Cá nhân'])
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });
  it('requires explicit patient selection and never asks for a password', async () => {
    window.location.hash = '#/records';
    render(<App />);
    expect(await screen.findByText('Chọn hồ sơ bệnh nhân')).toBeInTheDocument();
    expect(screen.queryByLabelText('Mật khẩu')).not.toBeInTheDocument();
    expect(request.mock.calls.some(([path]) => path.startsWith('/medical-records'))).toBe(false);
  });
  it('books only after the patient confirms specialty, doctor and slot', async () => {
    const user = await signIn('/booking');
    await user.selectOptions(await screen.findByLabelText('Chuyên khoa'), 'specialty-1');
    await user.click(await screen.findByRole('button', { name: /Bác sĩ thử nghiệm/ }));
    await user.click(await screen.findByRole('button', { name: /Còn 1 chỗ/ }));
    expect(request.mock.calls.some(([path]) => path === '/appointments')).toBe(false);
    await user.click(screen.getByRole('button', { name: /Tiếp tục xác nhận/ }));
    expect(await screen.findByText('Xác nhận lịch khám')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Gửi lịch khám' }));
    await waitFor(() =>
      expect(request.mock.calls.some(([path]) => path === '/appointments')).toBe(true),
    );
    const options = request.mock.calls.find(([path]) => path === '/appointments')![1];
    expect(JSON.parse(options!.body as string)).toMatchObject({
      patientId: 'patient-1',
      scheduleId: 'schedule-1',
      specialtyId: 'specialty-1',
    });
    expect(
      await screen.findByText('Đã gửi lịch khám. Bệnh viện sẽ xác nhận với bạn.'),
    ).toBeInTheDocument();
  });
  it('keeps appointment cancellation behind a confirmation', async () => {
    const user = await signIn('/appointments');
    await user.click(await screen.findByRole('button', { name: 'Hủy lịch' }));
    expect(request.mock.calls.some(([path]) => path.endsWith('/cancel'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Hủy lịch khám' }));
    await waitFor(() =>
      expect(
        request.mock.calls.some(([path]) => path === '/appointments/appointment-1/cancel'),
      ).toBe(true),
    );
  });
  it('states that payment is mock and retains the key after an uncertain response', async () => {
    const user = await signIn('/invoices/invoice-1');
    await user.click(await screen.findByRole('button', { name: /Thanh toán mô phỏng/ }));
    expect(await screen.findByText(/Không chuyển tiền thật/)).toBeInTheDocument();
    const base = request.getMockImplementation()!;
    let attempts = 0;
    request.mockImplementation(async <T,>(path: string, options?: RequestInit) => {
      if (path === '/payments/mock' && attempts++ === 0) throw new ApiError('NETWORK_ERROR', 0);
      return base(path, options) as never;
    });
    await user.click(screen.getByRole('button', { name: 'Xác nhận mô phỏng' }));
    expect(await screen.findByText(/Chưa kết nối được máy chủ/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xác nhận mô phỏng' }));
    await waitFor(() =>
      expect(request.mock.calls.filter(([path]) => path === '/payments/mock')).toHaveLength(2),
    );
    const calls = request.mock.calls.filter(([path]) => path === '/payments/mock');
    expect(new Headers(calls[0][1]?.headers).get('Idempotency-Key')).toBe(
      new Headers(calls[1][1]?.headers).get('Idempotency-Key'),
    );
  });
});
