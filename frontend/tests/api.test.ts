import { describe, it, expect, vi } from 'vitest';
import { ApiError, createApiClient, errorMessage } from '../src/lib/api';
const tokens = { accessToken: 'old-access', refreshToken: 'old-refresh', expiresIn: 900 };
const response = (data: unknown, status = 200, code?: string) =>
  new Response(
    JSON.stringify({ success: status < 400, data, message: 'test', meta: code ? { code } : null }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
describe('patient API client', () => {
  it('scopes clinical requests to the selected profile and keeps account requests unscoped', async () => {
    const fetcher = vi.fn().mockImplementation(() => Promise.resolve(response({ ok: true })));
    const client = createApiClient('/api/v1', fetcher);
    client.setTokens(tokens);
    client.setPatientId('patient-a');
    await client.request('/medical-records');
    expect(fetcher.mock.calls[0][1].headers.get('X-Patient-Id')).toBe('patient-a');
    client.setPatientId('patient-b');
    await client.request('/invoices');
    expect(fetcher.mock.calls[1][1].headers.get('X-Patient-Id')).toBe('patient-b');
    await client.request('/patient-links');
    expect(fetcher.mock.calls[2][1].headers.has('X-Patient-Id')).toBe(false);
    client.setTokens(null);
    client.setTokens(tokens);
    await client.request('/auth/me');
    expect(fetcher.mock.calls[3][1].headers.has('X-Patient-Id')).toBe(false);
  });
  it('sends access token without browser cookies', async () => {
    const fetcher = vi.fn().mockResolvedValue(response({ id: 'patient' }));
    const client = createApiClient('/api/v1', fetcher);
    client.setTokens(tokens);
    const result = await client.request('/patients/me');
    expect(result.data).toEqual({ id: 'patient' });
    const options = fetcher.mock.calls[0][1];
    expect(options.headers.get('Authorization')).toBe('Bearer old-access');
    expect(options.credentials).toBe('omit');
    expect(options.cache).toBe('no-store');
  });
  it('rotates refresh once for simultaneous expired requests', async () => {
    let refreshCount = 0;
    const fetcher = vi.fn(async (url: string, options: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        refreshCount++;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return response({ ...tokens, accessToken: 'new-access', refreshToken: 'new-refresh' });
      }
      return new Headers(options.headers).get('Authorization') === 'Bearer new-access'
        ? response({ ok: true })
        : response(null, 401, 'INVALID_TOKEN');
    });
    const client = createApiClient('/api/v1', fetcher as typeof fetch);
    client.setTokens(tokens);
    const results = await Promise.all([
      client.request('/patients/me'),
      client.request('/invoices'),
    ]);
    expect(refreshCount).toBe(1);
    expect(results.every((r) => r.success)).toBe(true);
  });
  it('does not refresh when current password is wrong', async () => {
    const fetcher = vi.fn().mockResolvedValue(response(null, 401, 'INVALID_CREDENTIALS'));
    const client = createApiClient('/api/v1', fetcher);
    client.setTokens(tokens);
    await expect(client.request('/auth/change-password', { method: 'POST' })).rejects.toMatchObject(
      { code: 'INVALID_CREDENTIALS' },
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('revoked refresh clears session and notifies the application', async () => {
    const fetcher = vi
      .fn()
      .mockImplementation((url: string) =>
        Promise.resolve(
          response(null, 401, url.endsWith('/auth/refresh') ? 'TOKEN_REUSED' : 'INVALID_TOKEN'),
        ),
      );
    const client = createApiClient('/api/v1', fetcher);
    const expired = vi.fn();
    client.onExpired(expired);
    client.setTokens(tokens);
    await expect(client.request('/patients/me')).rejects.toMatchObject({ code: 'TOKEN_REUSED' });
    expect(expired).toHaveBeenCalledTimes(1);
    await expect(client.request('/invoices')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
  it('logout during refresh cannot restore tokens', async () => {
    let finish: (value: Response) => void = () => undefined;
    let start: () => void = () => undefined;
    const started = new Promise<void>((resolve) => {
      start = resolve;
    });
    const fetcher = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/auth/refresh')) {
        start();
        return new Promise<Response>((resolve) => {
          finish = resolve;
        });
      }
      return Promise.resolve(response(null, 401, 'INVALID_TOKEN'));
    });
    const client = createApiClient('/api/v1', fetcher);
    client.setTokens(tokens);
    const request = client.request('/patients/me');
    const rejected = expect(request).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    await started;
    client.setTokens(null);
    finish(response({ ...tokens, accessToken: 'late-access' }));
    await rejected;
    await expect(client.request('/patients/me')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
  it('network errors use a Vietnamese message without exposing server details', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('sensitive internal error'));
    const client = createApiClient('/api/v1', fetcher);
    await expect(client.publicRequest('/hospital')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
    expect(errorMessage(new ApiError('SLOT_FULL', 409))).toContain('chọn giờ khác');
    expect(errorMessage(new Error('secret'))).not.toContain('secret');
  });
  it('preserves caller cancellation instead of reporting a network failure', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetcher = vi.fn().mockRejectedValue(new DOMException('Abort', 'AbortError'));
    const client = createApiClient('/api/v1', fetcher);
    await expect(
      client.publicRequest('/hospital', { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
