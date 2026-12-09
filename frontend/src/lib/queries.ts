import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Envelope } from './types';
export function useApiQuery<T>(
  key: readonly unknown[],
  path: string,
  options: { enabled?: boolean; public?: boolean; interval?: number } = {},
) {
  return useQuery<Envelope<T>>({
    queryKey: key,
    queryFn: ({ signal }) =>
      options.public ? api.publicRequest<T>(path, { signal }) : api.request<T>(path, { signal }),
    enabled: options.enabled,
    refetchInterval: options.interval,
  });
}
