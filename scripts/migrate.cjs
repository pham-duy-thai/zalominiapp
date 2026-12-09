// The Prisma wrapper validates the PostgreSQL target before applying migrations.
process.argv.splice(2, 0, 'migrate', 'deploy');
require('./prisma.cjs');
