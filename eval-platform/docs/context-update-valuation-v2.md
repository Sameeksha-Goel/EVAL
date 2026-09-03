# Context.md — replacement sections (valuation engine v2)

`Context.md` lives in the Claude project knowledge, not in this repo, so it is
read-only from a coding session. Paste the three blocks below over the matching
sections of your Context.md.

---

## 1. Replace the `### site_visits`, `### valuation_inputs` entries and ADD the new tables, under `## Database Schema`

```
### cases                                   [MODIFIED]
...existing fields...
+ loanType (home_loan | cc_limit | lap | other)
+ totalPlotAreaSqmt, roadWideningDeductionSqmt, netPlotAreaSqmt
+ adoptedExtentSqmt, adoptedExtentSource
    (as_per_deed | as_per_site | least_of_both | manual)
~ area_sqmt, area_unit  -- DEPRECATED, superseded by land_parcels.
                           Still present; dropped after the UI is rewritten.

### land_parcels                            [NEW]
id, caseId, sourceDocumentId, sortOrder,
khasraNo, plotNo, ownerNames[],
areaValue, areaUnit, areaSqmt,
village, tehsil, district
  -- One row per khasra/plot. Replaces the cases.area_sqmt scalar so
     agricultural and industrial multi-parcel properties are representable.

### building_floors                         [NEW]
id, caseId, sortOrder, floorLabel,
plinthAreaSqmt, heightM, ageYears,
replacementRate, depreciationPct,
constructionType, conditionExterior, conditionInterior
  -- One row per floor (Basement / G.F. / F.F. / Mumty / ...).
     Replaces the hardcoded gf_/ff_ column pairs.
     depreciationPct is VALUER JUDGMENT, defaulted from firm settings.

### case_facts                              [NEW]
id, caseId, fieldName, fieldLabel, value, unit,
sourceDocumentId, sourceFieldId,
resolutionMethod (single_source | merged | manual_override),
hasConflict, conflictingValues (JSONB),
lockedBy, lockedAt
UNIQUE (caseId, fieldName)
  -- Canonical value per field, reconciled across MULTIPLE sale deeds.
     A case is no longer assumed to have exactly one deed.

### evidence_attachments                    [NEW]
id, caseId, kind, fileUrl, caption,
annexureOrder, sourceRef, uploadedBy, uploadedAt
Evidence kind enum:
  circle_rate_page | market_comparable | gps_map |
  location_plan | photo_sheet | nec_copy | other

### firm_settings                           [NEW]
firmId (unique),
realisablePct (85), distressPct (75),
buildingTotalLifeYears (75), defaultDepreciationPct (10),
guidelineRounding (nearest_thousand), fmvRounding (down_to_lakh),
bighaToSqmt, biswaToSqmt, biswansiToSqmt   -- NULL = unsupported, never guessed
defaultRccRateResidential (18000), defaultRccRateOther (17000)
  -- Every percentage the engine uses lives here. No percentage is a
     constant in code. realisable is 85%, NOT the old hardcoded 90%.

### site_visits                             [MODIFIED]
+ boundaryNorthDeed, boundarySouthDeed,
  boundaryEastDeed, boundaryWestDeed
+ deedBoundariesNotMentioned
    (existing boundary_* columns mean "as per SITE")
~ gf_plinth_sqmt, ff_plinth_sqmt, gf_height_m, ff_height_m,
  future_life_yrs, dimensions_match  -- DEPRECATED, superseded by
                                        building_floors. Not yet dropped.
! dim_north_m / dim_south_m / dim_east_m / dim_west_m LEFT UNTOUCHED.
  A later session replaces them with a multi-segment dimensions table
  (North = 26.00+22.00+9.00+35.30). Do not extend them.

### valuation_inputs                        [MODIFIED]
+ baseLandCircleRate
+ circleRateAdjustments (JSONB)
    [{reason: "colony road", pct: 10}, {reason: "park facing", pct: 10}]
+ effectiveLandCircleRate    -- computed, stored for audit
+ circleRateSourceRef        -- "igrsup.gov.in, page 37, row 57"
+ circleRateEvidenceId       -> evidence_attachments
~ land_circle_rate, gf_construction_rate,
  ff_construction_rate  -- DEPRECATED, not yet dropped.

New enums:
  AreaUnit:  sqmt | sqft | sqyd | acre | hectare |
             bigha | biswa | biswansi
  RoundingRule: none | nearest_thousand | nearest_lakh |
                down_to_lakh | nearest_ten_thousand
Confidence enum GAINS:
  absent_in_document   -- field genuinely not in the document,
                          distinct from "unreadable"
```

---

## 2. Replace `## Valuation Calculations (Auto-computed)`

```
All money and area use Decimal. No JS floats anywhere in the stack.
Implemented in lib/valuation/engine.ts as PURE functions — no DB access,
no clock reads. Every intermediate value is returned for audit.

Circle Rate Method:
  effectiveLandRate = baseLandCircleRate x (1 + sum(adjustments.pct)/100)
  landValue         = netPlotAreaSqmt x effectiveLandRate
  constructionArea  = sum(buildingFloors.plinthAreaSqmt)
  buildingValue     = constructionArea x constructionCircleRate
  guidelineValue    = round(landValue + buildingValue + boundaryWallValue,
                            firmSettings.guidelineRounding)

Market Rate Method (per floor):
  replacement  = plinthAreaSqmt x replacementRate
  depreciation = replacement x (depreciationPct / 100)
  netValue     = replacement - depreciation

  depreciationPct is an INPUT (valuer judgment, typically 10%).
  The engine also returns suggestedDepreciationPct = (age/totalLife) x 100
  for DISPLAY BESIDE the input. It is never auto-applied.

Final Summary:
  total       = landValue + buildingValue + extras + amenities
                + misc + services
  fmv         = round(total, firmSettings.fmvRounding)
  realisable  = fmv x firmSettings.realisablePct / 100   (85, not 90)
  distress    = fmv x firmSettings.distressPct   / 100   (75)

Amount in words: lib/utils/amountInWords.ts, Indian numbering
(crore/lakh/thousand), handles paise.

Validation: lib/validation/rules.ts, rules R1-R8. NON-BLOCKING warnings
surfaced to the reviewer, never hard failures.

Golden regression: tests/fixtures/ac-brothers.ts + npm test.
THREE figures in the source report do not reconcile — see
docs/valuation-reconciliation.md. The formulas were NOT adjusted to
force a match.
```

---

## 3. Replace the tail of `## Current Status`

```
Phase 8 complete:            ✓  (partial — see note below)

Phase 8b — Valuation engine rewrite:  ✓ backend only
  ✓ Schema v2: land_parcels, building_floors, case_facts,
    evidence_attachments, firm_settings (+ 6 new enums)
  ✓ Migration 20260801120000_valuation_engine_v2 — ADDITIVE ONLY,
    verified against real Postgres. NOT YET APPLIED to Railway.
  ✓ lib/units.ts — exact conversions; bigha/biswa/biswansi throw
    UnitNotConfiguredError rather than guessing
  ✓ lib/valuation/engine.ts — pure, Decimal, per-floor depreciation
    as valuer input with a display-only suggestion
  ✓ lib/validation/rules.ts — R1-R8
  ✓ lib/utils/amountInWords.ts — Indian numbering
  ✓ tests/ — 29 tests, golden A.C. Brothers case passing
  ✓ scripts/migrate-floors.ts — idempotent backfill, --dry-run
  ⚠ realisable was hardcoded 90%; the firm's correct value is 85%.
    Now firm_settings.realisablePct. Any report generated before this
    change used the wrong number.
  ⚠ 3 unreconciled figures in the golden case — see
    docs/valuation-reconciliation.md. Needs the domain expert.
  □ NOT DONE: UI. components/valuation/, components/site-visit/ and
    app/(dashboard)/cases/[id]/{valuation,site-visit} still read the
    deprecated gf_/ff_ columns. They must be rewritten before the
    deprecated columns can be dropped.
  □ NOT DONE: lib/reports/calculate.ts still contains the OLD engine
    (hardcoded 90%, 0.667 depreciation factor, two-floor assumption).
    It is what the app currently calls. Swapping it over is the next
    session's job.

Next step: Phase 8c — rewrite the valuation + site-visit UI against
building_floors / land_parcels, switch lib/reports/calculate.ts to the
new engine, then a second migration to drop the deprecated columns.
```
