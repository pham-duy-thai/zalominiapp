import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const config = vi.hoisted(() => ({
  CHAT_AI_PROVIDER: 'gemini',
  CHAT_AI_KEY: 'test-only',
  CHAT_AI_MODEL: 'configured-model',
}));
vi.mock('../src/config/env', () => ({ env: config }));
import { classify } from '../src/modules/chat/ai-provider';

const fetch = vi.fn<typeof globalThis.fetch>();
beforeEach(() => {
  config.CHAT_AI_PROVIDER = 'gemini';
  fetch.mockReset();
  vi.stubGlobal('fetch', fetch);
});
afterEach(() => vi.unstubAllGlobals());

it('sends minimized context to Gemini and accepts only structured intents', async () => {
  fetch.mockResolvedValue(
    Response.json({ candidates: [{ content: { parts: [{ text: '{"intent":"DOCTORS"}' }] } }] }),
  );
  expect(
    await classify(
      'Có bác sĩ không? 0987654321 test@example.com',
      {
        selected: {
          scheduleId: 'internal-id',
          at: 'private-slot',
          doctor: 'Sensitive',
          doctorId: 'doc-id',
          room: '01',
        },
      },
      ['Da liễu'],
    ),
  ).toEqual({ intent: 'DOCTORS' });
  const [url, options] = fetch.mock.calls[0];
  expect(url).toContain('configured-model:generateContent');
  expect(options?.headers).toMatchObject({ 'x-goog-api-key': 'test-only' });
  for (const privateValue of ['0987654321', 'test@example.com', 'internal-id', 'private-slot'])
    expect(options?.body).not.toContain(privateValue);
});

it('retries one upstream server failure and falls back when the provider times out', async () => {
  config.CHAT_AI_PROVIDER = 'openai';
  fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
  fetch.mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'));
  expect(await classify('Xin tư vấn đặt hẹn', {}, [])).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
    store: false,
    response_format: { type: 'json_object' },
  });
});

it('rejects a provider result that tries to invoke a booking directly', async () => {
  fetch.mockResolvedValue(
    Response.json({
      candidates: [
        { content: { parts: [{ text: '{"intent":"CONFIRM_BOOKING","patientId":"foreign"}' }] } },
      ],
    }),
  );
  expect(await classify('Yêu cầu giả mạo', {}, [])).toBeUndefined();
});
