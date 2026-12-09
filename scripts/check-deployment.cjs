// Read-only verification of a deployed API; never prints credentials or response bodies.
async function main() {
  const base = new URL(process.argv[2] || 'https://benhvienminhan.com');
  if (
    base.protocol !== 'https:' ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== '/'
  )
    throw new Error('Supply an HTTPS origin only, e.g. https://api.example.com');
  for (const [endpoint, validate] of [
    ['/health', (body) => body?.success === true && body.data?.status === 'ok'],
    ['/ready', (body) => body?.success === true && body.data?.database === 'connected'],
    ['/api/v1/hospital', (body) => body?.success === true && typeof body.data?.name === 'string'],
  ]) {
    const response = await fetch(new URL(endpoint, base), {
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
      cache: 'no-store',
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !validate(body))
      throw new Error(`${endpoint}: HTTP ${response.status}, expected API contract not satisfied`);
    console.info(`${endpoint}: OK`);
  }
  const response = await fetch(new URL('/api/v1/patients/me', base), {
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  if (response.status !== 401)
    throw new Error(`Unauthenticated patient endpoint: expected 401, received ${response.status}`);
  console.info('Protected patient endpoint: authentication required.');
  const admin = await fetch(new URL('/admin/', base), {
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  if (!admin.ok || !(await admin.text()).includes('Quản trị Mini App'))
    throw new Error('Admin page is unavailable at /admin/');
  for (const endpoint of ['/api/v1/admin/feedback', '/api/v1/admin/overview']) {
    const result = await fetch(new URL(endpoint, base), {
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    });
    if (result.status !== 401)
      throw new Error(`Protected admin endpoint: expected 401 at ${endpoint}`);
  }
  console.info('Admin page and protected feedback report: OK.');
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
