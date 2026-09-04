-- Phase 8.5 — Migration A (ADDITIVE + BACKFILL). case_type is RETAINED.
-- Drops nothing. case_type stays as the backfill source and rollback source;
-- it is removed later in Migration B, only after backfill is confirmed.

-- ── New enums (step 2) ──────────────────────────────────────────────────────
CREATE TYPE "PurposeOfValuation" AS ENUM ('housing_loan', 'cc_limit', 'lap');
CREATE TYPE "OwnershipSituation" AS ENUM ('present_owner', 'third_party_purchase');
CREATE TYPE "PropertyNature" AS ENUM ('residential', 'commercial', 'industrial', 'agricultural');

-- ── Case: three independent axes; case_type kept but made nullable ──────────
ALTER TABLE "Case" ALTER COLUMN "case_type" DROP NOT NULL;
ALTER TABLE "Case" ADD COLUMN "purpose_of_valuation" "PurposeOfValuation";
ALTER TABLE "Case" ADD COLUMN "ownership_situation"  "OwnershipSituation";
ALTER TABLE "Case" ADD COLUMN "property_nature"      "PropertyNature" DEFAULT 'residential';

-- ── ValuationInput: step 1 pct overrides, engine services, step 4 circle-rate,
--    step 5 comparable_found ──────────────────────────────────────────────────
ALTER TABLE "ValuationInput" ADD COLUMN "realisable_pct"                 DECIMAL(6,3);
ALTER TABLE "ValuationInput" ADD COLUMN "distress_pct"                   DECIMAL(6,3);
ALTER TABLE "ValuationInput" ADD COLUMN "services"                       JSONB;
ALTER TABLE "ValuationInput" ADD COLUMN "applied_land_circle_rate"       DECIMAL(14,2);
ALTER TABLE "ValuationInput" ADD COLUMN "circle_rate_road_basis"         TEXT;
ALTER TABLE "ValuationInput" ADD COLUMN "internal_road_uplift_pct"       DECIMAL(6,3) DEFAULT 10;
ALTER TABLE "ValuationInput" ADD COLUMN "park_uplift_pct"                DECIMAL(6,3) DEFAULT 10;
ALTER TABLE "ValuationInput" ADD COLUMN "lift_rate_add"                  DECIMAL(14,2);
ALTER TABLE "ValuationInput" ADD COLUMN "construction_circle_class"      TEXT;
ALTER TABLE "ValuationInput" ADD COLUMN "construction_circle_multiplier" DECIMAL(6,3) DEFAULT 1.5;
ALTER TABLE "ValuationInput" ADD COLUMN "depreciation_override"          DECIMAL(14,2);
ALTER TABLE "ValuationInput" ADD COLUMN "comparable_found"               BOOLEAN;

-- ── SiteVisit: step 4 circle-rate drivers + step 6 spec fields ──────────────
ALTER TABLE "SiteVisit" ADD COLUMN "faces_main_road"             BOOLEAN;
ALTER TABLE "SiteVisit" ADD COLUMN "faces_colony_road"           BOOLEAN;
ALTER TABLE "SiteVisit" ADD COLUMN "park_adjacent"               BOOLEAN;
ALTER TABLE "SiteVisit" ADD COLUMN "has_lift"                    BOOLEAN;
ALTER TABLE "SiteVisit" ADD COLUMN "construction_spec_floorwise" TEXT;
ALTER TABLE "SiteVisit" ADD COLUMN "electrical_installation"     TEXT;
ALTER TABLE "SiteVisit" ADD COLUMN "plumbing_installation"       TEXT;

-- ── Backfill ownership_situation from case_type (retained). Exact mapping: ──
--   third_party_purchase                -> ownership = third_party_purchase
--   present_owner|small_house|old_house -> ownership = present_owner
-- property_nature needs no backfill UPDATE: the column DEFAULT 'residential'
-- already sets every existing (legacy) row at ADD COLUMN time, and no UPDATE
-- may overwrite a value the app has since set (e.g. a commercial new-style case).
UPDATE "Case" SET "ownership_situation" = 'third_party_purchase'
  WHERE "case_type" = 'third_party_purchase';
UPDATE "Case" SET "ownership_situation" = 'present_owner'
  WHERE "case_type" IN ('present_owner', 'small_house', 'old_house');
