/**
 * Adapter mapping test. Verifies toCalcInput (DB rows -> CalcInput) feeds the
 * engine to reproduce the golden A.C. Brothers report. Pure — no Prisma.
 */
import test from "node:test"
import assert from "node:assert/strict"

import { toCalcInput, type AdapterRows } from "@/lib/valuation/toCalcInput"
import { valuate } from "@/lib/valuation/engine"

const ROWS: AdapterRows = {
  netPlotAreaSqmt: "7784.62",
  areaSqmtFallback: null,
  vi: {
    baseLandCircleRate: "30000",
    land_circle_rate: null,
    circleRateAdjustments: [{ reason: "colony road", pct: 10 }],
    construction_circle_rate: 17000,
    boundary_wall_value: 0,
    adopted_land_rate: 38500,
    extra_items: [],
    amenities: [],
    miscellaneous: [],
    services: [
      { description: "Compound wall", value: 3000000 },
      { description: "Pavements", value: 1000000 },
      { description: "Goods lift", value: 2000000 },
    ],
    realisable_pct: null,
    distress_pct: null,
  },
  floors: [
    { floorLabel: "Basement", plinthAreaSqmt: "2908.03", ageYears: 22, replacementRate: "15000", depreciationPct: "10" },
    { floorLabel: "G.F.", plinthAreaSqmt: "3147.10", ageYears: 22, replacementRate: "17000", depreciationPct: "10" },
    { floorLabel: "F.F.", plinthAreaSqmt: "2000.00", ageYears: 22, replacementRate: "14500", depreciationPct: "10" },
    { floorLabel: "Mumty", plinthAreaSqmt: "195.75", ageYears: 22, replacementRate: "12500", depreciationPct: "10" },
  ],
  settings: {
    realisablePct: "85", distressPct: "75", buildingTotalLifeYears: 75,
    guidelineRounding: "nearest_thousand", fmvRounding: "down_to_lakh",
  },
}

test("adapter: DB rows -> CalcInput -> engine reproduces A.C. Brothers", () => {
  const r = valuate(toCalcInput(ROWS))
  assert.equal(r.circle.landValue.toString(), "256892460")
  assert.equal(r.circle.buildingValue.toString(), "140264960")
  assert.equal(r.circle.guidelineValue.toString(), "397157000")
  assert.equal(r.market.fairMarketValue.toString(), "421400000")
  assert.equal(r.market.realisableValue.toString(), "358190000")
  assert.equal(r.market.distressValue.toString(), "316050000")
  const net = (l: string) => r.market.floors.find((f) => f.floorLabel === l)!.netValue.toString()
  assert.equal(net("Basement"), "39258405")
  assert.equal(net("G.F."), "48150630")
  assert.equal(net("F.F."), "26100000")
  assert.equal(net("Mumty"), "2202187.5")
})

test("adapter: per-case realisable_pct override wins over firm setting (E-22 used 90%)", () => {
  const withOverride: AdapterRows = { ...ROWS, vi: { ...ROWS.vi!, realisable_pct: 90 } }
  const r = valuate(toCalcInput(withOverride))
  // 421400000 x 90%
  assert.equal(r.market.realisableValue.toString(), "379260000")
})
