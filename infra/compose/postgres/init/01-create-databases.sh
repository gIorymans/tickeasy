#!/bin/bash
# Each service owns its own database on the shared PostgreSQL server.
# Runs only on first start, while the data volume is still empty.
set -euo pipefail

for db in identity catalog booking payment ticketing analytics notification; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<SQL
CREATE DATABASE ${db};
SQL
done
