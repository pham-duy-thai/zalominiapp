import { Router } from 'express';
import { getErpReader } from '../../integrations/erp';
import { endpoint, paging, paged } from '../../utils/http';
import { audit } from '../../utils/access';
import { db } from '../../config/database';
import { ApiError } from '../../utils/errors';
export const erpRoutes = Router();
async function safe<T>(read: () => Promise<T>) {
  try {
    return await read();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    // SQL/driver errors can contain server names, credentials and query values.
    throw new ApiError(503, 'ERP_UNAVAILABLE', 'ERP connection or mapping is unavailable');
  }
}
endpoint(
  erpRoutes,
  'get',
  '/status',
  'ERP configuration status',
  ['ADMIN'],
  async () => safe(async () => getErpReader().status()),
  undefined,
  200,
  '/admin/erp',
);
endpoint(
  erpRoutes,
  'get',
  '/schema',
  'Inspect ERP column metadata only',
  ['ADMIN'],
  async (_r, a) => {
    const data = await safe(() => getErpReader().schema());
    await audit(db, a, 'ERP_SCHEMA_READ', 'metadata');
    return data;
  },
  undefined,
  200,
  '/admin/erp',
);
endpoint(
  erpRoutes,
  'get',
  '/patients',
  'Read approved ERP patient view',
  ['ADMIN'],
  async (r, a) => {
    const p = paging(r.query);
    const data = await safe(() => getErpReader().patients(p.search ?? '', p.skip, p.limit));
    await audit(db, a, 'ERP_PATIENT_VIEW_READ', 'patient-view');
    return paged(data.rows, data.total, p);
  },
  undefined,
  200,
  '/admin/erp',
);
