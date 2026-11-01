#!/bin/sh
# Back up the PhotoSathi database to backups/ (D-066).
#
# Usage, from the project folder:
#   sh scripts/backup-db.sh                      # development stack
#   COMPOSE="docker compose -f docker-compose.prod.yml --env-file .env.prod" sh scripts/backup-db.sh
#
# Writes backups/photosathi-YYYYMMDD-HHMM.sql.gz (a plain pg_dump, gzipped)
# and keeps the newest 14, so a daily run holds two weeks. backups/ is
# git-ignored: dumps hold personal data and must never be committed.
# Uploaded photos live in the media volume and need copying separately.
#
# Restore into an empty database:
#   gunzip -c backups/<file>.sql.gz | $COMPOSE exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
set -eu

COMPOSE="${COMPOSE:-docker compose}"
KEEP=14
cd "$(dirname "$0")/.."
mkdir -p backups
file="backups/photosathi-$(date +%Y%m%d-%H%M).sql.gz"

# The database's own credentials are read inside the container, so no
# password passes through this script or the shell history.
$COMPOSE exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip > "$file"

# A dump of a few hundred bytes means pg_dump failed; don't keep it as a "backup".
if [ "$(wc -c < "$file")" -lt 1000 ]; then
  rm -f "$file"
  echo "Backup failed: the dump was empty." >&2
  exit 1
fi

# Keep only the newest $KEEP backups.
ls -1t backups/photosathi-*.sql.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "Saved $file ($(du -h "$file" | cut -f1))."
