import test from "node:test"
import assert from "node:assert/strict"

import { runValidation, type ValidationSnapshot } from "@/lib/validation/rules"
import { toSqmt } from "@/lib/units"
import { AC_BROTHERS, PARCELS, FIRM_SETTINGS, REPORTED } from "./fixtures/ac-brothers"

const ids = (f: ReturnType<typeof runValidation>) => f.map((x) => x.ruleId).sort()

/** A snapshot that passes everything, built so each test can break one thing. */
function clean(): ValidationSnapshot {
  return {
    ownershipSituation: "present_owner",
    totalPlotAreaSqmt: "1000.0000",
    roadWideningDeductionSqmt: "100.0000",
    netPlotAreaSqmt: "900.0000",
    adoptedExtentSqmt: "900.0000",
    deedExtentSqmt: "1000.0000",
    siteExtentSqmt: "900.0000",
    parcels: [
      { khasraNo: "A", areaValue: "1000", areaUnit: "sqmt", areaSqmt: "1000.0000" },
    ],
    floors: [{ floorLabel: "G.F.", plinthAreaSqmt: "500.0000", ageYears: 22 }],
    circleRateConstructionAreaSqmt: "500.0000",
    futureLifeYears: 53,
    presentDocumentTypes: ["sale_deed", "map_certificate_written"],
    facts: [{ fieldName: "owner_name", hasConflict: false }],
    firmSettings: { buildingTotalLifeYears: 75 },
  }
}

test("clean snapshot produces no findings", () => {
  assert.deepEqual(runValidation(clean()), [])
})

test("R1 fires when parcels do not sum to the total", () => {
  const s = clean()
  s.parcels.push({ khasraNo: "B", areaValue: "5", areaUnit: "sqmt", areaSqmt: "5.0000" })
  assert.deepEqual(ids(runValidation(s)), ["R1"])
})

test("R1 tolerates 0.05 sqmt", () => {
  const s = clean()
  // Perturb the case total, not the parcel — perturbing the parcel's stored
  // sqmt would (correctly) trip R5 instead.
  s.totalPlotAreaSqmt = "1000.0400"
  s.netPlotAreaSqmt = "900.0400"
  s.deedExtentSqmt = "1000.0400"
  assert.deepEqual(runValidation(s), [])
})

test("R5 catches a wrong sqmt even when the stated value has no decimals", () => {
  const s = clean()
  s.parcels[0].areaSqmt = "1000.0400"
  const found = runValidation(s)
  assert.deepEqual(ids(found), ["R5"])
})

test("R2 fires when net != total - road widening", () => {
  const s = clean()
  s.netPlotAreaSqmt = "950.0000"
  assert.deepEqual(ids(runValidation(s)), ["R2"])
})

test("R3 fires when floors do not match the circle-rate construction area", () => {
  const s = clean()
  s.circleRateConstructionAreaSqmt = "600.0000"
  assert.deepEqual(ids(runValidation(s)), ["R3"])
})

test("R4 warns when adopted extent is not the lesser of deed and site", () => {
  const s = clean()
  s.adoptedExtentSqmt = "1000.0000"
  const found = runValidation(s)
  assert.deepEqual(ids(found), ["R4"])
  assert.equal(found[0].severity, "warning")
})

test("R5 fires when stored sqmt does not match value + unit", () => {
  const s = clean()
  s.parcels = [{ khasraNo: "A", areaValue: "1", areaUnit: "acre", areaSqmt: "4000.0000" }]
  s.totalPlotAreaSqmt = "4000.0000"
  s.netPlotAreaSqmt = "3900.0000"
  s.deedExtentSqmt = "4000.0000"
  s.siteExtentSqmt = "3900.0000"
  s.adoptedExtentSqmt = "3900.0000"
  assert.deepEqual(ids(runValidation(s)), ["R5"])
})

test("R5 reports an unconfigured region unit instead of throwing", () => {
  const s = clean()
  s.parcels = [{ khasraNo: "A", areaValue: "1", areaUnit: "bigha", areaSqmt: "1000.0000" }]
  const found = runValidation(s)
  assert.deepEqual(ids(found), ["R5"])
  assert.match(found[0].message, /bighaToSqmt/)
})

test("R6 warns when age + future life != total building life", () => {
  const s = clean()
  s.futureLifeYears = 40
  const found = runValidation(s)
  assert.deepEqual(ids(found), ["R6"])
  assert.equal(found[0].expected, "75")
  assert.equal(found[0].actual, "62")
})

test("R7 fires on missing required documents", () => {
  const s = clean()
  s.ownershipSituation = "third_party_purchase"
  s.presentDocumentTypes = ["sale_deed"]
  const found = runValidation(s)
  assert.deepEqual(ids(found), ["R7"])
  assert.match(found[0].message, /map_certificate_written, nec/)
})

test("R8 fires once per unresolved conflicting fact", () => {
  const s = clean()
  s.facts = [
    { fieldName: "owner_name", fieldLabel: "Owner name", hasConflict: true },
    { fieldName: "extent", hasConflict: true },
    { fieldName: "khasra", hasConflict: false },
  ]
  assert.deepEqual(ids(runValidation(s)), ["R8", "R8"])
})

// ---------------------------------------------------------------- golden case

test("golden case: R1 fires on the real report (see OPEN Q3)", () => {
  const parcels = PARCELS.map((p) => ({
    khasraNo: p.khasraNo,
    areaValue: p.areaValue,
    areaUnit: p.areaUnit,
    areaSqmt: toSqmt(p.areaValue, p.areaUnit).toFixed(4),
  }))

  const s: ValidationSnapshot = {
    ownershipSituation: "present_owner",
    totalPlotAreaSqmt: REPORTED.totalPlotAreaSqmt,
    roadWideningDeductionSqmt: REPORTED.roadWideningDeductionSqmt,
    netPlotAreaSqmt: REPORTED.netPlotAreaSqmt,
    parcels,
    floors: AC_BROTHERS.floors.map((f) => ({
      floorLabel: f.floorLabel,
      plinthAreaSqmt: f.plinthAreaSqmt as string,
      ageYears: f.ageYears,
    })),
    circleRateConstructionAreaSqmt: REPORTED.constructionArea,
    futureLifeYears: 53,
    presentDocumentTypes: ["sale_deed", "map_certificate_written"],
    facts: [],
    firmSettings: { ...FIRM_SETTINGS },
  }

  const found = runValidation(s)
  // R1 only: the parcel-to-total gap from OPEN Q3. Everything else reconciles.
  assert.deepEqual(ids(found), ["R1"])
  assert.match(found[0].message, /7878\.2177/)
})
