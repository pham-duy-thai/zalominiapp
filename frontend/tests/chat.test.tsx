import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { api, ApiError } from '../src/lib/api';
import { Chat } from '../src/pages/chat';

vi.mock('../src/lib/session', () => ({ useSession: () => ({ session: null }) }));
vi.mock('zmp-sdk/apis', () => ({ openPhone: vi.fn() }));
const response = (data: unknown) => ({ data, success: true, message: 'OK', meta: null });
const welcome = {
  message: 'Bạn cần hỗ trợ gì?',
  actions: [{ id: 'book', type: 'INTENT', label: 'Đặt lịch' }],
  cards: [],
};
const first = {
  revision: 1,
  userText: 'Tôi muốn khám ngày mai',
  reply: {
    message: 'Chọn buổi khám',
    cards: [],
    actions: [{ id: 'pm', type: 'SELECT_PERIOD', label: 'Buổi chiều' }],
  },
};
const second = {
  revision: 2,
  userText: 'Buổi chiều',
  reply: { message: 'Còn chỗ 14:00', cards: [], actions: [] },
};
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

function openChat() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <QueryClientProvider client={new QueryClient()}>
        <Chat />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

it('uses server actions, retries with the same request ID and restores history on reload', async () => {
  let history: (typeof first | typeof second)[] = [];
  let fail = true;
  const retryKeys: string[] = [];
  const request = vi.spyOn(api, 'publicRequest').mockImplementation(async (_path, options) => {
    if (options?.method !== 'POST')
      return response({ revision: history.length, welcome, history: [...history] }) as never;
    const body = JSON.parse(String(options.body));
    if (body.text) {
      expect(body.text).toBe(first.userText);
      history.push(first);
      return response(first) as never;
    }
    expect(body).toMatchObject({ actionId: 'pm', revision: 1 });
    expect(body).not.toHaveProperty('text');
    retryKeys.push(body.requestId);
    if (fail) {
      fail = false;
      throw new ApiError('NETWORK_ERROR', 0);
    }
    history = [...history, second];
    return response(second) as never;
  });
  const user = userEvent.setup();
  const instance = openChat();
  await screen.findByText(welcome.message);
  await user.type(screen.getByRole('textbox', { name: 'Tin nhắn' }), first.userText);
  await user.click(screen.getByRole('button', { name: 'Gửi tin nhắn' }));
  await user.click(await screen.findByRole('button', { name: 'Buổi chiều' }));
  await user.click(await screen.findByRole('button', { name: 'Thử lại' }));
  await screen.findByText(second.reply.message);
  expect(retryKeys).toEqual([retryKeys[0], retryKeys[0]]);
  instance.unmount();
  openChat();
  await screen.findByText(second.reply.message);
  expect(screen.queryByRole('button', { name: 'Buổi chiều' })).not.toBeInTheDocument();
  expect(new Headers(request.mock.calls[0][1]?.headers).get('X-Chat-Key')).toBe(
    new Headers(request.mock.calls[request.mock.calls.length - 1]?.[1]?.headers).get('X-Chat-Key'),
  );
});

it('links directly to live chat without contacting the API in preview', () => {
  window.history.replaceState(null, '', '/?preview=1#/chat');
  const request = vi.spyOn(api, 'publicRequest');
  try {
    openChat();
    const link = screen.getByRole('link', { name: 'Mở chat thật' });
    expect(link).toHaveAttribute('href', new URL('/#/chat', window.location.origin).href);
    expect(request).not.toHaveBeenCalled();
  } finally {
    window.history.replaceState(null, '', '/');
  }
});
