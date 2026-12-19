#!/usr/bin/env sh
# Backs up the Docker deployment: PostgreSQL dump + uploaded files.
#   sh deploy/backup.sh                 # writes ./backups/db-<time>.sql.gz and uploads-<time>.tar.gz
#   KEEP_DAYS=30 sh deploy/backup.sh    # retention (default 14 days)
# Daily via cron:  0 3 * * *  cd /path/to/cms && sh deploy/backup.sh >> backups/backup.log 2>&1
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
STAMP=$(date +%Y%m%d-%H%M%S)
DIR=${BACKUP_DIR:-./backups}
mkdir -p "$DIR"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-cms}" -d "${POSTGRES_DB:-cms}" --no-owner | gzip > "$DIR/db-$STAMP.sql.gz"
docker compose exec -T app tar czf - -C /app/storage/uploads . > "$DIR/uploads-$STAMP.tar.gz"
find "$DIR" -name 'db-*.sql.gz' -mtime +"${KEEP_DAYS:-14}" -delete
find "$DIR" -name 'uploads-*.tar.gz' -mtime +"${KEEP_DAYS:-14}" -delete
echo "✔ backup selesai: $DIR/db-$STAMP.sql.gz, $DIR/uploads-$STAMP.tar.gz"
