#!/bin/sh
(
set -eu
# Sourced or executed once by the PostgreSQL image on an empty data volume.
SCHOOL_OWNER_SECRET=$(cat /run/secrets/pg_owner)
SCHOOL_API_SECRET=$(cat /run/secrets/pg_api)
SCHOOL_WORKER_SECRET=$(cat /run/secrets/pg_worker)
export SCHOOL_OWNER_SECRET SCHOOL_API_SECRET SCHOOL_WORKER_SECRET
psql --no-psqlrc --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv owner_password SCHOOL_OWNER_SECRET
\getenv api_password SCHOOL_API_SECRET
\getenv worker_password SCHOOL_WORKER_SECRET
BEGIN;
CREATE ROLE school_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'owner_password';
CREATE ROLE school_api LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'api_password';
CREATE ROLE school_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'worker_password';
ALTER DATABASE learning OWNER TO school_owner;
REVOKE ALL ON DATABASE learning FROM PUBLIC;
GRANT CONNECT ON DATABASE learning TO school_api, school_worker;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
COMMIT;
SQL
unset SCHOOL_OWNER_SECRET SCHOOL_API_SECRET SCHOOL_WORKER_SECRET
)
