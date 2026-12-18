#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Uso: $0 <caminho_do_arquivo.dump> --confirm-restore" >&2
  exit 1
fi

DUMP_FILE="$1"
CONFIRM_FLAG="${2:-}"

if [ "$CONFIRM_FLAG" != "--confirm-restore" ]; then
  echo "Restauracao bloqueada por seguranca. Passe --confirm-restore como segundo argumento para sobrescrever o banco." >&2
  exit 1
fi

if [ ! -f "$DUMP_FILE" ]; then
  echo "Arquivo de dump nao encontrado: $DUMP_FILE" >&2
  exit 1
fi

CONTAINER_NAME="${CONTAINER_NAME:-app-academia-db}"
POSTGRES_USER="${POSTGRES_USER:-academia}"
POSTGRES_DB="${POSTGRES_DB:-app_academia}"

if command -v docker >/dev/null 2>&1 && [ "$(docker ps -q -f "name=^/${CONTAINER_NAME}$" -f "status=running")" != "" ]; then
  TMP_PATH="/tmp/restore_$(basename "$DUMP_FILE")"
  docker cp "$DUMP_FILE" "${CONTAINER_NAME}:${TMP_PATH}"
  docker exec "$CONTAINER_NAME" pg_restore --clean --if-exists --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$TMP_PATH"
  docker exec "$CONTAINER_NAME" rm -f "$TMP_PATH" >/dev/null
elif [ -n "${DATABASE_URL:-}" ]; then
  pg_restore --clean --if-exists --no-owner --no-acl -d "$DATABASE_URL" "$DUMP_FILE"
else
  echo "Erro: container '$CONTAINER_NAME' parado e DATABASE_URL nao definida." >&2
  exit 1
fi

echo "Restauracao concluida a partir de $DUMP_FILE"
