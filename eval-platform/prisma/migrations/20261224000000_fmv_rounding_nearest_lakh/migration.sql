-- Valuer-confirmed: FMV, realisable and distress round to nearest lakh (ties down).
ALTER TABLE "FirmSettings" ALTER COLUMN "fmvRounding" SET DEFAULT 'nearest_lakh';
