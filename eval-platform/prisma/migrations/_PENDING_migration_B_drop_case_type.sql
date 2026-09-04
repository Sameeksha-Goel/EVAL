-- Phase 8.5 — Migration B (DROP case_type). DO NOT APPLY YET.
-- Promote to a numbered migration folder and deploy ONLY after:
--   (1) the app has run on ownership_situation/property_nature,
--   (2) no code path reads case_type, and
--   (3) the unmapped-rows count on real data is confirmed 0.
ALTER TABLE "Case" DROP COLUMN "case_type";
DROP TYPE "CaseType";
