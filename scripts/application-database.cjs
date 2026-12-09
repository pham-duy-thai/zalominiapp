function assertApplicationDatabase(url) {
  const p = new URL(url);
  if (p.protocol !== 'postgresql:') throw new Error('Application database must use PostgreSQL.');
  const name = p.pathname.slice(1);
  if (!/^minh_an_miniapp$/i.test(name || '') && !/^[a-z][a-z0-9_]*_test$/i.test(name || '')) {
    throw new Error(
      'Application writes require minh_an_miniapp or a dedicated _test database. ERP databases are blocked.',
    );
  }
  if (p.searchParams.getAll('schema').join(',') !== 'hospital')
    throw new Error('Application schema must be hospital.');
  return name;
}
module.exports = { assertApplicationDatabase };
