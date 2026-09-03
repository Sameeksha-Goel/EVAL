-- Valuation engine v2: multi-parcel land, multi-floor buildings, fact
-- reconciliation, evidence annexures, and firm-configurable percentages.
--
-- ADDITIVE ONLY. No column is dropped in this migration.
-- The gf_*/ff_*/land_circle_rate/area_sqmt columns are still read by the
-- valuation and site-visit UI. They are marked @deprecated in schema.prisma and
-- are dropped in a follow-up migration once those forms are rewritten and
-- scripts/migrate-floors.ts has backfilled + been verified in production.

-- ---------------------------------------------------------------- enums

CREATE TYPE "AreaUnit" AS ENUM ('sqmt', 'sqft', 'sqyd', 'acre', 'hectare', 'bigha', 'biswa', 'biswansi');
CREATE TYPE "ResolutionMethod" AS ENUM ('single_source', 'merged', 'manual_override');
CREATE TYPE "EvidenceKind" AS ENUM ('circle_rate_page', 'market_comparable', 'gps_map', 'location_plan', 'photo_sheet', 'nec_copy', 'other');
CREATE TYPE "RoundingRule" AS ENUM ('none', 'nearest_thousand', 'nearest_lakh', 'down_to_lakh', 'nearest_ten_thousand');
CREATE TYPE "LoanType" AS ENUM ('home_loan', 'cc_limit', 'lap', 'other');
CREATE TYPE "AdoptedSource" AS ENUM ('as_per_deed', 'as_per_site', 'least_of_both', 'manual');

-- New Confidence variant. Postgres cannot ADD VALUE inside a transaction block
-- on older versions; PG12+ allows it, and Prisma runs each migration file in a
-- transaction. IF NOT EXISTS makes this re-runnable.
ALTER TYPE "Confidence" ADD VALUE IF NOT EXISTS 'absent_in_document';

-- ---------------------------------------------------------------- Case

ALTER TABLE "Case"
  ADD COLUMN "loanType"                  "LoanType",
  ADD COLUMN "totalPlotAreaSqmt"         DECIMAL(14,4),
  ADD COLUMN "roadWideningDeductionSqmt" DECIMAL(14,4) DEFAULT 0,
  ADD COLUMN "netPlotAreaSqmt"           DECIMAL(14,4),
  ADD COLUMN "adoptedExtentSqmt"         DECIMAL(14,4),
  ADD COLUMN "adoptedExtentSource"       "AdoptedSource";

-- ---------------------------------------------------------------- SiteVisit

-- Existing boundary_* columns mean "as per site". These are the deed-side pair.
ALTER TABLE "SiteVisit"
  ADD COLUMN "boundaryNorthDeed"          TEXT,
  ADD COLUMN "boundarySouthDeed"          TEXT,
  ADD COLUMN "boundaryEastDeed"           TEXT,
  ADD COLUMN "boundaryWestDeed"           TEXT,
  ADD COLUMN "deedBoundariesNotMentioned" BOOLEAN NOT NULL DEFAULT false;

-- dim_north_m / dim_south_m / dim_east_m / dim_west_m are intentionally NOT
-- touched here. A later session replaces them with a multi-segment dimensions
-- table.

-- ---------------------------------------------------------------- ValuationInput

ALTER TABLE "ValuationInput"
  ADD COLUMN "baseLandCircleRate"      DECIMAL(14,2),
  ADD COLUMN "circleRateAdjustments"   JSONB,
  ADD COLUMN "effectiveLandCircleRate" DECIMAL(14,2),
  ADD COLUMN "circleRateSourceRef"     TEXT,
  ADD COLUMN "circleRateEvidenceId"    TEXT;

-- ---------------------------------------------------------------- LandParcel

CREATE TABLE "LandParcel" (
    "id"               TEXT NOT NULL,
    "caseId"           TEXT NOT NULL,
    "sourceDocumentId" TEXT,
    "sortOrder"        INTEGER NOT NULL DEFAULT 0,
    "khasraNo"         TEXT,
    "plotNo"           TEXT,
    "ownerNames"       TEXT[],
    "areaValue"        DECIMAL(14,6) NOT NULL,
    "areaUnit"         "AreaUnit" NOT NULL,
    "areaSqmt"         DECIMAL(14,4) NOT NULL,
    "village"          TEXT,
    "tehsil"           TEXT,
    "district"         TEXT,
    "created_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"       TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LandParcel_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LandParcel_caseId_sortOrder_idx" ON "LandParcel"("caseId", "sortOrder");

-- ---------------------------------------------------------------- BuildingFloor

CREATE TABLE "BuildingFloor" (
    "id"                TEXT NOT NULL,
    "caseId"            TEXT NOT NULL,
    "sortOrder"         INTEGER NOT NULL DEFAULT 0,
    "floorLabel"        TEXT NOT NULL,
    "plinthAreaSqmt"    DECIMAL(14,4) NOT NULL,
    "heightM"           DECIMAL(8,2),
    "ageYears"          INTEGER,
    "replacementRate"   DECIMAL(14,2) NOT NULL,
    "depreciationPct"   DECIMAL(6,3) NOT NULL,
    "constructionType"  TEXT,
    "conditionExterior" TEXT,
    "conditionInterior" TEXT,
    "created_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"        TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BuildingFloor_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BuildingFloor_caseId_sortOrder_idx" ON "BuildingFloor"("caseId", "sortOrder");

-- ---------------------------------------------------------------- CaseFact

CREATE TABLE "CaseFact" (
    "id"                TEXT NOT NULL,
    "caseId"            TEXT NOT NULL,
    "fieldName"         TEXT NOT NULL,
    "fieldLabel"        TEXT NOT NULL,
    "value"             TEXT NOT NULL,
    "unit"              TEXT,
    "sourceDocumentId"  TEXT,
    "sourceFieldId"     TEXT,
    "resolutionMethod"  "ResolutionMethod" NOT NULL,
    "hasConflict"       BOOLEAN NOT NULL DEFAULT false,
    "conflictingValues" JSONB,
    "lockedBy"          TEXT,
    "lockedAt"          TIMESTAMP(3),
    "created_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"        TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CaseFact_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CaseFact_caseId_fieldName_key" ON "CaseFact"("caseId", "fieldName");

-- ---------------------------------------------------------------- EvidenceAttachment

CREATE TABLE "EvidenceAttachment" (
    "id"            TEXT NOT NULL,
    "caseId"        TEXT NOT NULL,
    "kind"          "EvidenceKind" NOT NULL,
    "fileUrl"       TEXT NOT NULL,
    "caption"       TEXT,
    "annexureOrder" INTEGER NOT NULL DEFAULT 0,
    "sourceRef"     TEXT,
    "uploadedBy"    TEXT,
    "uploadedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EvidenceAttachment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EvidenceAttachment_caseId_annexureOrder_idx" ON "EvidenceAttachment"("caseId", "annexureOrder");

-- ---------------------------------------------------------------- FirmSettings

CREATE TABLE "FirmSettings" (
    "id"                        TEXT NOT NULL,
    "firmId"                    TEXT NOT NULL,
    "realisablePct"             DECIMAL(6,3) NOT NULL DEFAULT 85,
    "distressPct"               DECIMAL(6,3) NOT NULL DEFAULT 75,
    "buildingTotalLifeYears"    INTEGER NOT NULL DEFAULT 75,
    "defaultDepreciationPct"    DECIMAL(6,3) NOT NULL DEFAULT 10,
    "guidelineRounding"         "RoundingRule" NOT NULL DEFAULT 'nearest_thousand',
    "fmvRounding"               "RoundingRule" NOT NULL DEFAULT 'down_to_lakh',
    "bighaToSqmt"               DECIMAL(14,6),
    "biswaToSqmt"               DECIMAL(14,6),
    "biswansiToSqmt"            DECIMAL(14,6),
    "defaultRccRateResidential" DECIMAL(14,2) NOT NULL DEFAULT 18000,
    "defaultRccRateOther"       DECIMAL(14,2) NOT NULL DEFAULT 17000,
    "created_at"                TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"                TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FirmSettings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FirmSettings_firmId_key" ON "FirmSettings"("firmId");

-- ---------------------------------------------------------------- foreign keys

ALTER TABLE "LandParcel" ADD CONSTRAINT "LandParcel_caseId_fkey"
  FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LandParcel" ADD CONSTRAINT "LandParcel_sourceDocumentId_fkey"
  FOREIGN KEY ("sourceDocumentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuildingFloor" ADD CONSTRAINT "BuildingFloor_caseId_fkey"
  FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CaseFact" ADD CONSTRAINT "CaseFact_caseId_fkey"
  FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CaseFact" ADD CONSTRAINT "CaseFact_sourceDocumentId_fkey"
  FOREIGN KEY ("sourceDocumentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CaseFact" ADD CONSTRAINT "CaseFact_sourceFieldId_fkey"
  FOREIGN KEY ("sourceFieldId") REFERENCES "ExtractedField"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CaseFact" ADD CONSTRAINT "CaseFact_lockedBy_fkey"
  FOREIGN KEY ("lockedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "EvidenceAttachment" ADD CONSTRAINT "EvidenceAttachment_caseId_fkey"
  FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EvidenceAttachment" ADD CONSTRAINT "EvidenceAttachment_uploadedBy_fkey"
  FOREIGN KEY ("uploadedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FirmSettings" ADD CONSTRAINT "FirmSettings_firmId_fkey"
  FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ValuationInput" ADD CONSTRAINT "ValuationInput_circleRateEvidenceId_fkey"
  FOREIGN KEY ("circleRateEvidenceId") REFERENCES "EvidenceAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------- seed

-- Every firm gets settings at defaults so the engine never falls back to a
-- hardcoded percentage. bigha/biswa/biswansi stay NULL: they are region-specific
-- and units.ts throws UnitNotConfiguredError rather than guessing a value.
INSERT INTO "FirmSettings" ("id", "firmId", "updated_at")
SELECT 'fs_' || "id", "id", CURRENT_TIMESTAMP FROM "Firm"
ON CONFLICT ("firmId") DO NOTHING;
