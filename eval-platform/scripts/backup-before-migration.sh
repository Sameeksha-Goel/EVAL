#!/usr/bin/env bash
# Phase 8.5 — back up the real (Railway) database BEFORE applying Migration A.
# Run this first, on a machine that can reach Railway. It does NOT apply any
# migration — that is a separate run of scripts/apply-migration-a.sh.
#
# Verifies the dump actually succeeded and is usable (non-empty + readable TOC)
# and fails loudly otherwise, so a broken backup is never mistaken for a good one.
#
# Usage:
#   cd eval-platform
#   DATABASE_URL="postgresql://postgres:…@acela.proxy.rlwy.net:26571/railway" \
#     bash scripts/backup-before-migration.sh
#
# NOTE: use a pg_dump whose major version >= the server's (Railway is PG 16).
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to the Railway connection string (do NOT source .env — it would pick the localhost line)}"

OUT_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$OUT_DIR"
TS="$(date +%Y%m%d_%H%M%S)"
DUMP="$OUT_DIR/eval_railway_${TS}.dump"

echo "=== pg_dump (custom format) -> $DUMP ==="
# Named --dbname flag (not a positional arg) so Git Bash / MINGW never treats
# the URL or -Fc as a stray positional. All values double-quoted.
if ! pg_dump -Fc --no-owner --no-acl --dbname="$DATABASE_URL" -f "$DUMP"; then
  echo "FAIL: pg_dump exited non-zero. Backup NOT usable." >&2
  rm -f "$DUMP"
  exit 1
fi

if [ ! -s "$DUMP" ]; then
  echo "FAIL: dump file is 0 bytes. Backup NOT usable." >&2
  rm -f "$DUMP"
  exit 1
fi

# A real custom-format dump has a readable table-of-contents; garbage does not.
if ! pg_restore -l "$DUMP" >/dev/null 2>&1; then
  echo "FAIL: dump exists but pg_restore cannot read its table-of-contents. Backup NOT usable." >&2
  exit 1
fi

BYTES="$(wc -c < "$DUMP" | tr -d ' ')"
echo
echo "=== BACKUP VERIFIED ==="
echo "  file : $(cd "$OUT_DIR" && pwd)/$(basename "$DUMP")"
echo "  size : ${BYTES} bytes"
echo
echo "Restore path (DESTRUCTIVE — drops & recreates objects in the target DB):"
echo "  pg_restore --clean --if-exists --no-owner --no-acl -d \"\$DATABASE_URL\" \"$DUMP\""
