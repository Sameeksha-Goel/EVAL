-- Report Group B inputs. Additive only: empty columns, no data touched.
ALTER TABLE "Case" ADD COLUMN "owner_mobile" TEXT;

ALTER TABLE "LandParcel" ADD COLUMN "deedNo" TEXT;

ALTER TABLE "SiteVisit" ADD COLUMN "air_conditioning" BOOLEAN,
  ADD COLUMN "air_conditioning_note" TEXT,
  ADD COLUMN "fire_fighting" BOOLEAN,
  ADD COLUMN "fire_fighting_note" TEXT,
  ADD COLUMN "rain_water_harvesting" BOOLEAN,
  ADD COLUMN "rain_water_note" TEXT;
