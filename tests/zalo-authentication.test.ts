import { describe, it, expect, vi } from 'vitest';
import { ZaloGraphAuthentication } from '../src/integrations/zalo-authentication';
describe('official Zalo server verification', () => {
  it('uses the server-returned ID and sends the token only in an HTTPS header', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ id: '123456789012345', error: 0 }), { status: 200 }),
      );
    expect(await new ZaloGraphAuthentication(fetcher).verify('opaque-test-token')).toEqual({
      zaloUserId: '123456789012345',
    });
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe('https://graph.zalo.me/v2.0/me?fields=id');
    expect(url).not.toContain('opaque-test-token');
    expect(options.headers.access_token).toBe('opaque-test-token');
    expect(options.redirect).toBe('error');
  });
  it.each([{ error: -201 }, { id: 1234567890 }, { id: 'bad' }, { id: '123', error: -1 }])(
    'fails closed for unverified identity %#',
    async (body) => {
      const fetcher = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
      await expect(new ZaloGraphAuthentication(fetcher).verify('invalid')).rejects.toMatchObject({
        status: 401,
        code: 'ZALO_INVALID_TOKEN',
      });
    },
  );
  it('reports Zalo outages without trusting a client-side ID', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('raw internal token detail'));
    await expect(new ZaloGraphAuthentication(fetcher).verify('secret')).rejects.toMatchObject({
      status: 503,
      code: 'ZALO_UNAVAILABLE',
    });
  });
});
