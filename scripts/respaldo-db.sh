#!/usr/bin/env bash
set -Eeuo pipefail

: "${SUPABASE_DB_URL:?Define SUPABASE_DB_URL con la cadena de conexión PostgreSQL del proyecto Supabase}"

DESTINO="${BACKUP_DIR:-./backups/$(date -u +%Y%m%dT%H%M%SZ)}"
mkdir -p "$DESTINO"

pg_dump "$SUPABASE_DB_URL" \
  --schema=public --schema-only --no-owner \
  --file="$DESTINO/respaldo_esquema.sql"

pg_dump "$SUPABASE_DB_URL" \
  --schema=public --data-only --no-owner --no-privileges \
  --file="$DESTINO/respaldo_datos.sql"

psql "$SUPABASE_DB_URL" -X -qAt -v ON_ERROR_STOP=1 \
  -f "$(dirname "$0")/../supabase/backups/exportar_roles.sql" \
  > "$DESTINO/respaldo_roles.sql"

printf 'Respaldos generados en %s\n' "$DESTINO"
ls -lh "$DESTINO/respaldo_esquema.sql" "$DESTINO/respaldo_datos.sql" "$DESTINO/respaldo_roles.sql"
