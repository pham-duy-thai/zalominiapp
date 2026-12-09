import { operations } from '../utils/http';
export function openapi() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const op of operations) {
    const path = ('/api/v1' + op.path).replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
    const params = [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({
      name: m[1],
      in: 'path',
      required: true,
      schema: { type: 'string', format: 'uuid' },
    }));
    const queryParams: Record<string, string[]> = {
      '/api/v1/queue': ['date', 'room'],
      '/api/v1/medical-records': ['patientId'],
      '/api/v1/lab-results': ['recordId'],
      '/api/v1/patients': ['gender'],
      '/api/v1/doctors': ['specialtyId'],
      '/api/v1/appointments': ['view', 'from', 'to', 'order'],
    };
    const parameters: unknown[] = [...params];
    if (op.method === 'get') {
      if (path.endsWith('/schedules'))
        for (const name of ['from', 'to'])
          parameters.push({
            name,
            in: 'query',
            required: true,
            schema: { type: 'string', format: 'date-time' },
          });
      else if (!params.length && !['/api/v1/hospital', '/api/v1/auth/me'].includes(path))
        for (const name of ['page', 'limit', 'search'])
          parameters.push({
            name,
            in: 'query',
            schema: { type: name === 'search' ? 'string' : 'integer' },
          });
      for (const name of queryParams[path] ?? [])
        parameters.push({
          name,
          in: 'query',
          required: path.endsWith('/queue'),
          schema: { type: 'string' },
        });
    }
    if (path === '/api/v1/payments/mock')
      parameters.push({
        name: 'Idempotency-Key',
        in: 'header',
        required: true,
        schema: { type: 'string', minLength: 8, maxLength: 100 },
      });
    if (op.roles?.includes('PATIENT'))
      parameters.push({
        name: 'X-Patient-Id',
        in: 'header',
        required: false,
        description:
          'Selected patient UUID. Required for Zalo patient clinical operations; must be actively linked to the authenticated account.',
        schema: { type: 'string', format: 'uuid' },
      });
    (paths[path] ??= {})[op.method] = {
      summary: op.summary,
      tags: [op.path.split('/')[1]],
      description: op.roles ? `Roles: ${op.roles.join(', ')}` : undefined,
      security: op.roles ? [{ bearerAuth: [] }] : [],
      parameters,
      ...(op.body
        ? { requestBody: { required: true, content: { 'application/json': { schema: op.body } } } }
        : {}),
      responses: Object.fromEntries(
        [200, 201, 400, 401, 403, 404, 409, 422, 429, 500, 501, 503].map((code) => [
          String(code),
          {
            description: code < 300 ? 'Success' : 'Error',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' } } },
          },
        ]),
      ),
    };
  }
  paths['/health'] = {
    get: { summary: 'Process liveness', responses: { 200: { description: 'Alive' } } },
  };
  paths['/ready'] = {
    get: {
      summary: 'Database readiness',
      responses: {
        200: { description: 'Connected' },
        503: { description: 'Database unavailable' },
      },
    },
  };
  return {
    openapi: '3.1.0',
    info: {
      title: 'Hospital Zalo Mini App API',
      version: '1.0.0',
      description:
        'Synthetic demo data. MOCK payments only; HIS and Zalo are not connected. Monetary amounts are decimal strings; timestamps are UTC ISO 8601.',
    },
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        Envelope: {
          type: 'object',
          required: ['success', 'data', 'message', 'meta'],
          properties: {
            success: { type: 'boolean' },
            data: {},
            message: { type: 'string' },
            meta: {},
          },
        },
      },
    },
  };
}
