#!/usr/bin/env bash
set -euo pipefail

RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER_NAME="${CONTAINER_NAME:-app-academia-db}"
POSTGRES_USER="${POSTGRES_USER:-academia}"
POSTGRES_DB="${POSTGRES_DB:-app_academia}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
BACKUP_DIR="$REPO_ROOT/backups"
mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
FILENAME="${POSTGRES_DB}_${TIMESTAMP}.dump"
OUT_FILE="$BACKUP_DIR/$FILENAME"

if command -v docker >/dev/null 2>&1 && [ "$(docker ps -q -f "name=^/${CONTAINER_NAME}$" -f "status=running")" != "" ]; then
  TMP_PATH="/tmp/$FILENAME"
  docker exec "$CONTAINER_NAME" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-acl -f "$TMP_PATH"
  docker cp "${CONTAINER_NAME}:${TMP_PATH}" "$OUT_FILE"
  docker exec "$CONTAINER_NAME" rm -f "$TMP_PATH" >/dev/null
elif [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl -f "$OUT_FILE"
else
  echo "Erro: container '$CONTAINER_NAME' parado e DATABASE_URL não definida." >&2
  exit 1
fi

if [ ! -s "$OUT_FILE" ]; then
  echo "Erro: arquivo de backup vazio em $OUT_FILE" >&2
  exit 1
fi

find "$BACKUP_DIR" -type f -name "*.dump" -mtime +"$RETENTION_DAYS" -delete
SIZE_BYTES="$(wc -c < "$OUT_FILE")"
echo "Backup criado: $OUT_FILE ($SIZE_BYTES bytes) | Retencao: ${RETENTION_DAYS} dias"
