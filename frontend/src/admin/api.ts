import { createApiClient } from '../lib/api';
// Dedicated in-memory staff session; never uses patient tokens or local storage.
export const adminApi = createApiClient('/api/v1', undefined, false);
