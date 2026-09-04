#!/usr/bin/env bash
# Phase 8.5 — apply Migration A (additive + backfill) to the real database,
# TRANSACTIONALLY, from a machine that can reach Railway.
#
# Guards: refuses to apply if total cases == 0 or any unmapped case_type rows.
# Applies Migration A in ONE transaction (atomic rollback on any error).
# Does NOT apply Migration B (the case_type drop stays parked).
#
# Usage:
#   cd eval-platform
#   DATABASE_URL="postgresql://…railway…" bash scripts/apply-migration-a.sh
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to the Railway connection string}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIG="$HERE/prisma/migrations/20260904000000_phase_8_5_additive_backfill/migration.sql"
[ -f "$MIG" ] || { echo "Migration file not found: $MIG"; exit 1; }

echo "=== Pre-flight counts (real DB) ==="
psql --dbname="$DATABASE_URL" -P pager=off -v ON_ERROR_STOP=1 <<'SQL'
SELECT count(*) AS total,
  count(*) FILTER (WHERE case_type='third_party_purchase')                       AS third_party,
  count(*) FILTER (WHERE case_type IN ('present_owner','small_house','old_house')) AS present_owner_group,
  count(*) FILTER (WHERE case_type IS NULL)                                        AS null_newstyle,
  count(*) FILTER (WHERE case_type IS NOT NULL AND case_type NOT IN
    ('third_party_purchase','present_owner','small_house','old_house'))            AS unmapped
FROM "Case";
SQL

read -r TOTAL UNMAPPED < <(psql --dbname="$DATABASE_URL" -tAX -F' ' -v ON_ERROR_STOP=1 -c \
  "SELECT count(*), count(*) FILTER (WHERE case_type IS NOT NULL AND case_type NOT IN ('third_party_purchase','present_owner','small_house','old_house')) FROM \"Case\";")

# Strip CR/whitespace (Windows psql appends \r) so the numeric guards below
# compare cleanly instead of erroring out and failing open.
TOTAL="$(printf %s "${TOTAL:-0}" | tr -cd 0-9)"; TOTAL="${TOTAL:-0}"
UNMAPPED="$(printf %s "${UNMAPPED:-0}" | tr -cd 0-9)"; UNMAPPED="${UNMAPPED:-0}"
echo "guards -> total=${TOTAL} unmapped=${UNMAPPED}"
if [ "${TOTAL:-0}" -eq 0 ]; then
  echo "HALT: total cases = 0 (sanity guard). Nothing applied."; exit 1
fi
if [ "${UNMAPPED:-0}" -ne 0 ]; then
  echo "HALT: ${UNMAPPED} unmapped case_type row(s). Nothing applied. Rows:"
  psql --dbname="$DATABASE_URL" -P pager=off -c "SELECT id, case_number, case_type FROM \"Case\" WHERE case_type IS NOT NULL AND case_type NOT IN ('third_party_purchase','present_owner','small_house','old_house');"
  exit 1
fi

echo "=== Guards passed. Applying Migration A in ONE transaction ==="
psql --dbname="$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f "$MIG"
echo
echo "=== Migration A applied. Migration B NOT applied (parked). ==="
echo "Then sync Prisma's ledger without re-running the SQL:"
echo "  npx prisma migrate resolve --applied 20260904000000_phase_8_5_additive_backfill"
