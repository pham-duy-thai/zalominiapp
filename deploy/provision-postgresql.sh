#!/usr/bin/env bash
set -euo pipefail
umask 077

# Run in a new backend release directory after installing PostgreSQL and npm dependencies.
cd -- "$(dirname -- "$0")/.."
test -f .env
test -f prisma/migrations/migration_lock.toml
test ! -e .postgresql-provisioning.env

if grep -Eq '^DATABASE_URL=postgresql://' .env; then
  echo 'This release already has a PostgreSQL connection.' >&2
  exit 1
fi

db_name=minh_an_miniapp
owner_password=$(openssl rand -hex 32)
app_password=$(openssl rand -hex 32)
owner_url="postgresql://minh_an_miniapp_owner:${owner_password}@127.0.0.1:5432/${db_name}?schema=hospital"
app_url="postgresql://minh_an_miniapp_app:${app_password}@127.0.0.1:5432/${db_name}?schema=hospital"

sudo -v
sudo -u postgres psql -X -v ON_ERROR_STOP=1 -d postgres <<SQL
BEGIN;
CREATE ROLE minh_an_miniapp_owner LOGIN PASSWORD '$owner_password';
CREATE ROLE minh_an_miniapp_app LOGIN PASSWORD '$app_password';
COMMIT;
CREATE DATABASE minh_an_miniapp OWNER minh_an_miniapp_owner;
REVOKE ALL ON DATABASE minh_an_miniapp FROM PUBLIC;
GRANT CONNECT ON DATABASE minh_an_miniapp TO minh_an_miniapp_app;
SQL

printf 'MIGRATION_DATABASE_URL=%s\nDATABASE_URL=%s\n' "$owner_url" "$app_url" > .postgresql-provisioning.env
sudo -u postgres psql -X -v ON_ERROR_STOP=1 -d "$db_name" <<'SQL'
CREATE SCHEMA hospital AUTHORIZATION minh_an_miniapp_owner;
GRANT USAGE ON SCHEMA hospital TO minh_an_miniapp_app;
ALTER DEFAULT PRIVILEGES FOR ROLE minh_an_miniapp_owner IN SCHEMA hospital
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO minh_an_miniapp_app;
ALTER DEFAULT PRIVILEGES FOR ROLE minh_an_miniapp_owner IN SCHEMA hospital
  GRANT USAGE, SELECT ON SEQUENCES TO minh_an_miniapp_app;
SQL

# Generated clients must be readable by the separate systemd service user.
(umask 022; npm run db:generate)
MIGRATION_DATABASE_URL="$owner_url" npm run db:migrate
sudo -u postgres psql -X -v ON_ERROR_STOP=1 -d "$db_name" <<'SQL'
REVOKE ALL ON TABLE hospital._prisma_migrations FROM minh_an_miniapp_app;
SQL
DATABASE_URL="$app_url" npm run db:check
sed -E '/^(DATABASE_URL|MIGRATION_DATABASE_URL|ERP_ENABLED)=/d' .env > .env.postgresql
printf '\nDATABASE_URL=%s\nERP_ENABLED=false\n' "$app_url" >> .env.postgresql
mv -- .env.postgresql .env
echo 'PostgreSQL is ready for this release. Keep .postgresql-provisioning.env private for future migrations.'
