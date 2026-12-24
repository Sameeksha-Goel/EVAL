-- Report data: map areas/numbers on the case; circle-rate locality + tin-shed rate on the valuation input. Additive only.
ALTER TABLE "Case" ADD COLUMN "mapPlotAreaSqmt" DECIMAL(14,4),
  ADD COLUMN "approved_map_no" TEXT,
  ADD COLUMN "approved_map_date" TEXT,
  ADD COLUMN "compounded_map_no" TEXT,
  ADD COLUMN "compounded_map_date" TEXT,
  ADD COLUMN "map_authority" TEXT;

ALTER TABLE "ValuationInput" ADD COLUMN "circle_rate_locality" TEXT,
  ADD COLUMN "tin_shed_circle_rate" DECIMAL(14,2);
