# EVAL — Handoff: valuation engine v2 (backend session)

Paste this into a planning chat. Self-contained; assumes no repo access.

**Read this first:** the new engine is written, tested, and NOT WIRED UP. The
running app still calls the old engine with the wrong percentages. And three
numbers in the golden case are blocked on a domain-expert answer — planning
past them produces rework.

---

## 1. What this session was

Schema migration + valuation calculation engine rewrite. Backend, schema and
tests only. UI explicitly out of scope.

Stack: Next.js 16, Prisma 7, PostgreSQL on Railway, TypeScript strict.

---

## 2. Why the rewrite happened

The old schema could not represent real valuation cases:

| Problem | Old | New |
|---|---|---|
| Floors hardcoded as columns (`gf_plinth_sqmt`, `ff_plinth_sqmt`, `gf_construction_rate`, `ff_construction_rate`) | 2 fixed floors | `BuildingFloor` rows — Basement / G.F. / F.F. / Mumty, each with own area, rate, depreciation |
| `cases.area_sqmt` single scalar | 1 area | `LandParcel` rows — N khasra parcels summing to a total |
| One sale deed per case assumed | no reconciliation | `CaseFact` — canonical value per field, conflicts tracked |
| `realisable_value` hardcoded 90% | constant in code | `FirmSettings.realisablePct`, correct value **85** |
| Depreciation as straight-line formula | auto-applied | valuer **input**, with computed suggestion shown alongside, never auto-applied |

---

## 3. What was built

**Schema** — 5 new models, 6 new enums:

- `LandParcel` — caseId, sourceDocumentId, sortOrder, khasraNo, plotNo, ownerNames[], areaValue, areaUnit, areaSqmt, village/tehsil/district
- `BuildingFloor` — caseId, sortOrder, floorLabel, plinthAreaSqmt, heightM, ageYears, replacementRate, depreciationPct, constructionType, conditionExterior/Interior
- `CaseFact` — fieldName, fieldLabel, value, unit, sourceDocumentId, sourceFieldId, resolutionMethod, hasConflict, conflictingValues, lockedBy/At. `@@unique([caseId, fieldName])`
- `EvidenceAttachment` — kind, fileUrl, caption, annexureOrder, sourceRef
- `FirmSettings` — one per firm; realisablePct 85, distressPct 75, buildingTotalLifeYears 75, defaultDepreciationPct 10, guidelineRounding, fmvRounding, bigha/biswa/biswansiToSqmt (nullable), default RCC rates

Enums: `AreaUnit`, `ResolutionMethod`, `EvidenceKind`, `RoundingRule`, `LoanType`, `AdoptedSource`. `Confidence` gains `absent_in_document` (genuinely not in the doc — distinct from `unreadable`).

Modified: `Case` (+loanType, totalPlotAreaSqmt, roadWideningDeductionSqmt, netPlotAreaSqmt, adoptedExtentSqmt, adoptedExtentSource), `SiteVisit` (+4 deed-side boundary columns, deedBoundariesNotMentioned), `ValuationInput` (+baseLandCircleRate, circleRateAdjustments JSON, effectiveLandCircleRate, circleRateSourceRef, circleRateEvidenceId).

**Code:**

- `lib/units.ts` — exact constants (acre 4046.8564224, sqft 0.09290304, sqyd 0.83612736, hectare 10000). Bigha/biswa/biswansi are region-specific, read from FirmSettings, throw `UnitNotConfiguredError` if unset. Never guessed.
- `lib/valuation/engine.ts` — pure, no DB, no clock. `circleRateValuation` / `marketRateValuation` / `valuate`. Every intermediate returned for audit.
- `lib/validation/rules.ts` — R1–R8, non-blocking findings (`{ruleId, severity, message, expected, actual}`).
- `lib/utils/amountInWords.ts` — Indian numbering, handles paise.
- `scripts/migrate-floors.ts` — idempotent backfill, `--dry-run`.
- `tests/` — 29 tests, node:test + tsx. Golden A.C. Brothers fixture.
- `prisma/migrations/20260801120000_valuation_engine_v2/`

Decimal (via `Prisma.Decimal`) everywhere. Zero JS floats in money or area.

---

## 4. Decisions made that a planner needs to know

**Migration is ADDITIVE ONLY — nothing was dropped.**
The spec said remove `gf_plinth_sqmt`, `ff_plinth_sqmt`, `gf_height_m`,
`ff_height_m`, `future_life_yrs`, `dimensions_match`, `gf_construction_rate`,
`ff_construction_rate`, `land_circle_rate`. Those are read by four files that
were off-limits this session (`components/valuation/valuation-form.tsx`,
`components/site-visit/site-visit-form.tsx`, and two `app/(dashboard)` pages).
Dropping them would leave the repo failing typecheck and Railway deploy failing.
They are marked `@deprecated` in the schema and drop in a **second migration**
after the UI is rewritten and the backfill is verified in production.

`dim_north_m` / `dim_south_m` / `dim_east_m` / `dim_west_m` were left entirely
untouched per instruction — a later session replaces them with a multi-segment
dimensions table (North = 26.00+22.00+9.00+35.30).

**Three deviations from the written spec:**

1. **R5 compares forward** (stated value → sqmt), not backward as specced.
   Backward rounds to the source value's decimal places, so a parcel stated as
   "1 acre" would accept any stored area within ±half an acre. My own test
   caught this. Algebraically equivalent; only forward is numerically useful.
2. **`baseLandCircleRate` is nullable**, not non-null `Decimal`. Adding non-null
   to a live table needs a default, and a default of 0 silently values land at
   zero. The engine requires it and fails loudly instead.
3. **Added `biswansiToSqmt`** to FirmSettings. `AreaUnit` includes `biswansi`
   but the settings spec listed only bigha and biswa, so biswansi would have
   been unconvertible.

---

## 5. THREE OPEN QUESTIONS — need the domain expert

The golden case (A.C. Brothers) reproduces 14 of 17 figures exactly. Three do
not. Formulas were **not** adjusted to force a match.

**Q1 — guidelineValue is 1,000 short.**
Raw 397,157,420. `nearest_thousand` → 397,157,000. Report says 397,158,000.
Only reachable by rounding **UP** to the thousand, or by a boundary wall value
of ₹580–1,580 missing from the fixture.
→ *Does the firm round guideline value up to the next thousand, or is there a
boundary wall figure?* If up: `RoundingRule` needs an `up_to_thousand` variant.

**Q2 — realisable/distress are not `fmv × pct`.**
FMV 421,400,000. Computed 358,190,000 / 316,050,000. Report shows
358,200,000 / 316,000,000. No half-up rule fits both — `nearest_lakh` matches
realisable but not distress; `down_to_lakh` the reverse. Banker's rounding fits
both, but only because 316,050,000 lands exactly on a midpoint (coincidence;
Indian valuation practice doesn't use banker's).
→ *Are these rounded at all?* If they're hand-adjusted per report, they need to
be **editable overrides with the computed figure shown beside them**, not a
rounding rule. That's a schema + UI decision, not a formula one.

**Q3 — khasra acreages don't sum to the report's total.**
8 parcels = 1.94675 acre. × 4046.8564224 = 7878.2177 sqmt. Report says 7878.00.
Delta 0.2177 sqmt, 4× R1's 0.05 tolerance — **R1 fires on the firm's own signed
report.** Implied acre factor 4046.7446.
→ *Where did 7878.00 come from — sum of khasras, or independently stated?* If
independent, R1 should be a warning (not error) for multi-parcel cases.

No money figure depends on Q1 or Q3.

**Fourth item, not a mismatch:** every floor is 22 years old against 75-year
life → straight-line suggestion 29.33%. Valuer applied 10%. Handled correctly
(suggestion is display-only) but the review UI will show a 19-point gap on
every floor. Worth confirming the suggestion is useful at all, or whether a
condition-based table would serve better.

---

## 6. What is NOT done — the actual backlog

1. **`lib/reports/calculate.ts` still contains the OLD engine and is what the
   app calls.** Hardcoded 90% realisable, a `0.667` depreciation fudge factor,
   `ff_construction_rate × 0.9`, two-floor assumption, and it writes to the DB
   from inside the calculation. **Every report generated to date used 90% where
   the firm's figure is 85%** — roughly a ₹2.1 crore overstatement on a case the
   size of the golden one. Historical reports may need review.
2. **UI rewrite.** `components/valuation/valuation-form.tsx`,
   `components/site-visit/site-visit-form.tsx`,
   `app/(dashboard)/cases/[id]/valuation/page.tsx`,
   `app/(dashboard)/cases/[id]/site-visit/page.tsx` — all still read deprecated
   columns. Need repeatable floor rows and parcel rows, not fixed GF/FF fields.
3. **API routes** `app/api/cases/[id]/valuation/route.ts` and
   `app/api/site-visits/[id]/route.ts` need the same treatment.
4. **No UI exists** for `CaseFact` reconciliation, `EvidenceAttachment`
   annexures, or `FirmSettings`. Models are there; screens are not.
5. **Second migration** to drop deprecated columns — only after 1–3 ship and the
   backfill is verified in production.
6. **`prisma generate` has not been run**, so `scripts/migrate-floors.ts`
   currently shows 9 type errors, all "model doesn't exist on PrismaClient".
   They vanish after generate.
7. Report generator (`generate-docx.ts` / `generate-html.ts`) still renders the
   old two-floor shape.

---

## 7. Verification actually performed

- Schema validated + formatted via `prisma-schema-wasm`.
- Migration applied against **real Postgres** (PGlite, in-process): full chain
  from `init`, then again over pre-seeded legacy rows. Legacy columns intact,
  `FirmSettings` seed idempotent, new enum value present.
- 29/29 tests pass.
- `tsc --strict` clean on all four new lib modules and both test files.
- Migration was hand-written, not generated — the sandbox is blocked from
  downloading Prisma's native engines, so `migrate diff` was unavailable.
  **Nothing was run against Railway.**

Apply order: `npx prisma generate` → `npx prisma migrate deploy` →
`npx ts-node scripts/migrate-floors.ts --dry-run` → live run.

---

## 8. Suggested next session boundaries

Do not combine these. Each is one session.

- **8c** — swap `lib/reports/calculate.ts` to the new engine; update the two API
  routes. Backend only, keeps UI compiling against a compatibility shim.
- **8d** — rewrite valuation + site-visit UI for repeatable floor/parcel rows.
- **8e** — second migration dropping deprecated columns.
- **8f** — CaseFact reconciliation UI (needs the multi-deed workflow designed
  first — this is a product question, not an engineering one).
- **Blocked on expert:** Q1/Q2/Q3 above. Q2 in particular may change the schema
  (override columns on `ValuationResult`).
