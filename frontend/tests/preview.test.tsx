import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/app';
import { previewRequest, resetPreview } from '../src/lib/preview-data';
import { previewEnabled } from '../src/lib/preview-mode';
vi.mock('zmp-sdk/apis', () => ({
  getAccessToken: vi.fn(() => {
    throw new Error('SDK must not run');
  }),
  openPhone: vi.fn(),
  scanQRCode: vi.fn(),
}));
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  resetPreview();
});
it('requires a satisfaction score and confirms sample feedback submission', async () => {
  window.history.replaceState(null, '', '/?preview=1#/feedback');
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'));
  render(<App />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Nguyễn Minh Anh/ }));
  const submit = await screen.findByRole('button', { name: 'Gửi đánh giá' });
  expect(submit).toBeDisabled();
  await user.click(screen.getByRole('radio', { name: '4 sao - Hài lòng' }));
  await user.type(screen.getByRole('textbox'), 'Nhân viên hướng dẫn tận tình');
  await user.click(submit);
  expect(await screen.findByText('Cảm ơn bạn đã chia sẻ!')).toBeInTheDocument();
  expect(screen.getByText('Đã gửi đánh giá mẫu trong chế độ xem thử.')).toBeInTheDocument();
  expect(network).not.toHaveBeenCalled();
});
it('opens sample profiles and the home screen without SDK authentication or network', async () => {
  window.history.replaceState(null, '', '/?preview=1#/');
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'));
  render(<App />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Nguyễn Minh Anh/ }));
  expect(
    await screen.findByText('XEM THỬ · Dữ liệu mẫu, không phát sinh giao dịch thật'),
  ).toBeInTheDocument();
  await user.click(await screen.findByRole('link', { name: /Xét nghiệm/ }));
  expect(await screen.findByText('Glucose (dữ liệu mẫu)')).toBeInTheDocument();
  expect(network).not.toHaveBeenCalled();
});
it('keeps sample mutations isolated between patient profiles', async () => {
  await previewRequest(
    '/appointments',
    {
      method: 'POST',
      body: JSON.stringify({
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        scheduleId: 'schedule-doctor-0',
        reason: 'Preview booking',
      }),
    },
    'preview-self',
  );
  const own = await previewRequest<unknown[]>('/appointments', {}, 'preview-self');
  const child = await previewRequest<unknown[]>('/appointments', {}, 'preview-child');
  expect(own.data).toHaveLength(2);
  expect(child.data).toHaveLength(1);
  window.history.replaceState(null, '', '/');
  expect(previewEnabled()).toBe(false);
});
it.each([
  ['/booking', 'Đặt lịch khám'],
  ['/appointments', 'Lịch khám của tôi'],
  ['/records', 'Hồ sơ sức khỏe'],
  ['/records/record-sample', 'Chi tiết lần khám'],
  ['/results', 'Kết quả xét nghiệm'],
  ['/invoices', 'Viện phí'],
  ['/invoices/invoice-sample', 'Chi tiết viện phí'],
  ['/notifications', 'Thông báo'],
  ['/queue?room=P.101', 'Số thứ tự khám'],
  ['/profile', 'Cá nhân'],
  ['/profile/edit', 'Chỉnh sửa hồ sơ'],
  ['/hospital', 'Thông tin bệnh viện'],
  ['/help', 'Hướng dẫn & hỗ trợ'],
])('renders the %s screen with the real preview transport', async (path, title) => {
  window.history.replaceState(null, '', `/?preview=1#${path}`);
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'));
  render(<App />);
  const user = userEvent.setup();
  if (!['/hospital', '/help'].includes(path))
    await user.click(await screen.findByRole('button', { name: /Nguyễn Minh Anh/ }));
  expect(await screen.findByRole('heading', { name: title, level: 1 })).toBeInTheDocument();
  expect(screen.queryByText('Chưa tải được dữ liệu')).not.toBeInTheDocument();
  expect(network).not.toHaveBeenCalled();
});
it('shows sample cancellation in its own tab and creates an unread notification', async () => {
  await previewRequest(
    '/appointments/appointment-sample/cancel',
    { method: 'POST' },
    'preview-self',
  );
  const cancelled = await previewRequest<import('../src/lib/types').Appointment[]>(
    '/appointments?view=cancelled',
    {},
    'preview-self',
  );
  const history = await previewRequest<import('../src/lib/types').Appointment[]>(
    '/appointments?view=history',
    {},
    'preview-self',
  );
  expect(cancelled.data).toHaveLength(1);
  expect(cancelled.data[0].status).toBe('CANCELLED');
  expect(history.data).toHaveLength(1);
  expect(history.data[0].status).toBe('COMPLETED');
  const notices = await previewRequest<import('../src/lib/types').Notice[]>('/notifications');
  expect(notices.data[0]).toMatchObject({ title: 'Appointment cancelled', readAt: null });
});
it('returns slots on the selected day and preserves the booked doctor and room', async () => {
  const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const response = await previewRequest<import('../src/lib/types').Schedule[]>(
    `/doctors/doctor-1/schedules?from=${encodeURIComponent(`${day}T00:00:00+07:00`)}`,
  );
  const schedule = response.data[0];
  const slots = await previewRequest<import('../src/lib/types').Slot[]>(
    `/doctors/doctor-1/schedules/${schedule.id}/slots`,
  );
  expect(slots.data).toHaveLength(16);
  expect(
    new Date(slots.data[0].startsAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }),
  ).toBe(day);
  const booked = await previewRequest<import('../src/lib/types').Appointment>(
    '/appointments',
    {
      method: 'POST',
      body: JSON.stringify({ scheduleId: schedule.id, startsAt: slots.data[0].startsAt }),
    },
    'preview-self',
  );
  expect(booked.data.schedule.doctorId).toBe('doctor-1');
  expect(booked.data.schedule.id).toBe(schedule.id);
});
it('links a sample relative once and resets the whole sample session', async () => {
  const options = { method: 'POST', body: JSON.stringify({ linkCode: `MA-${'m'.repeat(43)}` }) };
  await previewRequest('/patient-links', options);
  await previewRequest('/patient-links', options);
  expect((await previewRequest<unknown[]>('/patient-links')).data).toHaveLength(3);
  resetPreview();
  expect((await previewRequest<unknown[]>('/patient-links')).data).toHaveLength(2);
});
