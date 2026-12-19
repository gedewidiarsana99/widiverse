#!/usr/bin/env sh
# Restores a backup made by deploy/backup.sh. OVERWRITES the current database and uploads.
#   sh deploy/restore.sh backups/db-20260101-030000.sql.gz backups/uploads-20260101-030000.tar.gz
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
DB_FILE=${1:?file db-*.sql.gz}
UP_FILE=${2:-}
printf "Database dan file upload saat ini akan DITIMPA. Ketik 'ya' untuk lanjut: "
read -r ok; [ "$ok" = "ya" ] || { echo "Dibatalkan."; exit 1; }
U=${POSTGRES_USER:-cms}; D=${POSTGRES_DB:-cms}
docker compose stop app
docker compose exec -T db psql -U "$U" -d postgres -c "DROP DATABASE IF EXISTS \"$D\" WITH (FORCE);" -c "CREATE DATABASE \"$D\" OWNER \"$U\";"
gunzip -c "$DB_FILE" | docker compose exec -T db psql -q -U "$U" -d "$D"
if [ -n "$UP_FILE" ]; then
  docker compose run --rm --no-deps --entrypoint sh app -c "rm -rf /app/storage/uploads/* && tar xzf - -C /app/storage/uploads" < "$UP_FILE"
fi
docker compose start app
echo "✔ restore selesai"
