import { z } from 'zod';
import { ZaloAuthentication } from './contracts';
import { ApiError } from '../utils/errors';

// SDK getAccessToken -> official Graph /me. Only the server-returned app-scoped ID is used.
// Never accept getUserInfo().id / a userId supplied by the client as proof of identity.
export class ZaloGraphAuthentication implements ZaloAuthentication {
  constructor(private fetcher: typeof fetch = (...args) => fetch(...args)) {}
  async verify(accessToken: string) {
    try {
      const response = await this.fetcher('https://graph.zalo.me/v2.0/me?fields=id', {
        headers: { access_token: accessToken, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
        cache: 'no-store',
      });
      if (response.status === 429 || response.status >= 500)
        throw new ApiError(503, 'ZALO_UNAVAILABLE', 'Zalo verification temporarily unavailable');
      const body: unknown = await response.json();
      const parsed = z
        .object({ id: z.string().regex(/^\d{1,128}$/), error: z.number().optional() })
        .safeParse(body);
      if (!response.ok || !parsed.success || parsed.data.error)
        throw new ApiError(401, 'ZALO_INVALID_TOKEN', 'Zalo token could not be verified');
      return { zaloUserId: parsed.data.id };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, 'ZALO_UNAVAILABLE', 'Zalo verification temporarily unavailable');
    }
  }
}
export const zaloAuthentication = new ZaloGraphAuthentication();
