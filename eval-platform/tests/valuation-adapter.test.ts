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
  propertyNature: null,
  vi: {
    applied_land_circle_rate: null,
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
    depreciation_override: null,
  },
  floors: [
    { floorLabel: "Basement", plinthAreaSqmt: "2908.03", ageYears: 22, replacementRate: "15000", depreciationPct: "10" },
    { floorLabel: "G.F.", plinthAreaSqmt: "3147.10", ageYears: 22, replacementRate: "17000", depreciationPct: "10" },
    { floorLabel: "F.F.", plinthAreaSqmt: "2000.00", ageYears: 22, replacementRate: "14500", depreciationPct: "10" },
    { floorLabel: "Mumty", plinthAreaSqmt: "195.75", ageYears: 22, replacementRate: "12500", depreciationPct: "10" },
  ],
  settings: {
    realisablePct: "85", distressPct: "75", buildingTotalLifeYears: 75,
    guidelineRounding: "nearest_thousand", fmvRounding: "nearest_lakh",
    defaultRccRateResidential: 18000, defaultRccRateOther: 17000,
  },
}

test("adapter: DB rows -> CalcInput -> engine reproduces A.C. Brothers", () => {
  const r = valuate(toCalcInput(ROWS))
  assert.equal(r.circle.landValue.toString(), "256892460")
  assert.equal(r.circle.buildingValue.toString(), "140264960")
  assert.equal(r.circle.guidelineValue.toString(), "397157000")
  assert.equal(r.market.fairMarketValue.toString(), "421400000")
  assert.equal(r.market.realisableValue.toString(), "358200000")
  assert.equal(r.market.distressValue.toString(), "316000000")
  const net = (l: string) => r.market.floors.find((f) => f.floorLabel === l)!.netValue.toString()
  assert.equal(net("Basement"), "39258405")
  assert.equal(net("G.F."), "48150630")
  assert.equal(net("F.F."), "26100000")
  assert.equal(net("Mumty"), "2202187.5")
})

test("adapter: per-case realisable_pct override wins over firm setting (E-22 used 90%)", () => {
  const withOverride: AdapterRows = { ...ROWS, vi: { ...ROWS.vi!, realisable_pct: 90 } }
  const r = valuate(toCalcInput(withOverride))
  // 421400000 x 90% = 379260000 -> nearest lakh
  assert.equal(r.market.realisableValue.toString(), "379300000")
})

test("step 5: replacement rate defaults by property nature when floor rate absent", () => {
  const rows: AdapterRows = {
    ...ROWS, propertyNature: "residential",
    floors: [{ floorLabel: "G.F.", plinthAreaSqmt: "100", ageYears: 0, replacementRate: null, depreciationPct: "0" }],
  }
  const r = valuate(toCalcInput(rows))
  // 100 × 18000 (residential firm default), no depreciation
  assert.equal(r.market.floors[0].replacementRate.toString(), "18000")
  assert.equal(r.market.floors[0].netValue.toString(), "1800000")
})

test("step 5: non-residential uses the other RCC default", () => {
  const rows: AdapterRows = {
    ...ROWS, propertyNature: "industrial",
    floors: [{ floorLabel: "G.F.", plinthAreaSqmt: "100", ageYears: 0, replacementRate: null, depreciationPct: "0" }],
  }
  assert.equal(valuate(toCalcInput(rows)).market.floors[0].replacementRate.toString(), "17000")
})

test("step 5: depreciation override wins over per-floor entry; no auto formula", () => {
  const withOverride: AdapterRows = {
    ...ROWS, vi: { ...ROWS.vi!, depreciation_override: 20 },
  }
  // every floor now depreciates 20% regardless of its own 10%
  for (const f of valuate(toCalcInput(withOverride)).market.floors)
    assert.equal(f.depreciationPct.toString(), "20")
})

test("step 5: no override + zero entry => zero depreciation (never auto)", () => {
  const rows: AdapterRows = {
    ...ROWS,
    floors: [{ floorLabel: "G.F.", plinthAreaSqmt: "100", ageYears: 50, replacementRate: "10000", depreciationPct: "0" }],
  }
  const f = valuate(toCalcInput(rows)).market.floors[0]
  assert.equal(f.depreciation.toString(), "0")          // not auto-depreciated despite age 50
  assert.ok(f.suggestedDepreciationPct !== null)          // suggestion still shown (display only)
})

test("distress: bank rule — PNB 80%, SBI 75%, per-case override still wins", () => {
  const noPct: AdapterRows = { ...ROWS, vi: { ...ROWS.vi!, distress_pct: null }, settings: { ...ROWS.settings!, distressPct: null } }
  assert.equal(toCalcInput({ ...noPct, bankName: "Punjab National Bank, Civil Lines" }).firmSettings.distressPct, 80)
  assert.equal(toCalcInput({ ...noPct, bankName: "PNB" }).firmSettings.distressPct, 80)
  assert.equal(toCalcInput({ ...noPct, bankName: "State Bank of India" }).firmSettings.distressPct, 75)
  assert.equal(toCalcInput({ ...noPct, bankName: "SBI" }).firmSettings.distressPct, 75)
  assert.equal(toCalcInput({ ...noPct, bankName: "Some Other Bank" }).firmSettings.distressPct, 75)
  const override: AdapterRows = { ...noPct, bankName: "PNB", vi: { ...noPct.vi!, distress_pct: 70 } }
  assert.equal(toCalcInput(override).firmSettings.distressPct, 70)
  // realisable stays 85% regardless of bank
  assert.equal(String(toCalcInput({ ...noPct, bankName: "PNB" }).firmSettings.realisablePct), "85")
})

test("circle-rate uplift from site-visit flags: both roads + park = +20%, only colony = 0", () => {
  const base: AdapterRows = { ...ROWS, vi: { ...ROWS.vi!, applied_land_circle_rate: null, circleRateAdjustments: null, baseLandCircleRate: 22500 } }
  const all = { faces_main_road: true, faces_colony_road: true, park_adjacent: true }
  const r1 = valuate(toCalcInput({ ...base, siteVisit: all }))
  assert.equal(r1.circle.effectiveLandRate.toString(), "27000") // 22500 x 1.20
  const r2 = valuate(toCalcInput({ ...base, siteVisit: { faces_main_road: false, faces_colony_road: true, park_adjacent: false } }))
  assert.equal(r2.circle.effectiveLandRate.toString(), "22500")
  const r3 = valuate(toCalcInput({ ...base, siteVisit: { faces_main_road: true, faces_colony_road: true, park_adjacent: false } }))
  assert.equal(r3.circle.effectiveLandRate.toString(), "24750") // roads only +10%
  const r4 = valuate(toCalcInput({ ...base, siteVisit: null })) // Parkland: flags unset
  assert.equal(r4.circle.effectiveLandRate.toString(), "22500")
})
