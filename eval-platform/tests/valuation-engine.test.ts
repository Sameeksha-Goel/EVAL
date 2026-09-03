import test from "node:test"
import assert from "node:assert/strict"

import { Decimal, toSqmt, fromSqmt, UnitNotConfiguredError } from "@/lib/units"
import { valuate, applyRounding } from "@/lib/valuation/engine"
import { amountInWords } from "@/lib/utils/amountInWords"
import { AC_BROTHERS, REPORTED, PARCELS, FIRM_SETTINGS } from "./fixtures/ac-brothers"

/** Exact decimal equality. No epsilon — these are money figures. */
function eq(actual: Decimal, expected: string, label: string) {
  assert.equal(
    actual.toString(),
    new Decimal(expected).toString(),
    `${label}: expected ${expected}, got ${actual.toString()}`,
  )
}

const result = valuate(AC_BROTHERS)

// ---------------------------------------------------------------- units

test("acre constant is exact", () => {
  eq(toSqmt("1", "acre"), "4046.8564224", "1 acre")
  eq(toSqmt("1", "hectare"), "10000", "1 hectare")
  eq(toSqmt("1", "sqft"), "0.09290304", "1 sqft")
  eq(toSqmt("1", "sqyd"), "0.83612736", "1 sqyd")
})

test("round-trips through sqmt", () => {
  eq(fromSqmt(toSqmt("1.94675", "acre"), "acre"), "1.94675", "acre round-trip")
})

test("bigha throws UnitNotConfiguredError rather than guessing", () => {
  assert.throws(() => toSqmt("1", "bigha", FIRM_SETTINGS), UnitNotConfiguredError)
  assert.throws(() => toSqmt("1", "biswa", {}), UnitNotConfiguredError)
  assert.throws(() => toSqmt("1", "bigha", { bighaToSqmt: 0 }), UnitNotConfiguredError)
  eq(toSqmt("1", "bigha", { bighaToSqmt: "2529.285264" }), "2529.285264", "configured bigha")
})

// ---------------------------------------------------------------- circle rate

test("circle rate: effective land rate applies adjustments", () => {
  eq(result.circle.totalAdjustmentPct, "10", "total adjustment pct")
  eq(result.circle.effectiveLandRate, "33000", "effective land rate")
})

test("circle rate: construction area is the sum of floor plinth areas", () => {
  eq(result.circle.constructionArea, REPORTED.constructionArea, "constructionArea")
})

test("circle rate: land and building values match the report", () => {
  eq(result.circle.landValue, REPORTED.circleLandValue, "circle landValue")
  eq(result.circle.buildingValue, REPORTED.circleBuildingValue, "circle buildingValue")
})

// ---------------------------------------------------------------- market rate

test("market rate: land value matches the report", () => {
  eq(result.market.landValue, REPORTED.marketLandValue, "market landValue")
})

test("market rate: every floor's net value matches the report", () => {
  for (const floor of result.market.floors) {
    const expected = REPORTED.floorNet[floor.floorLabel]
    assert.ok(expected, `no reported figure for floor ${floor.floorLabel}`)
    eq(floor.netValue, expected, `building net (${floor.floorLabel})`)
  }
})

test("market rate: building total matches the report", () => {
  eq(result.market.buildingValue, REPORTED.buildingValueTotal, "buildingValue total")
})

test("market rate: fair market value matches the report", () => {
  eq(result.market.fairMarketValue, REPORTED.fairMarketValue, "fairMarketValue")
})

test("depreciation is the valuer's input; the straight-line figure is only a suggestion", () => {
  for (const floor of result.market.floors) {
    eq(floor.depreciationPct, "10", `${floor.floorLabel} applied depreciationPct`)
    // 22 / 75 * 100 — offered for display, deliberately NOT applied.
    assert.equal(
      floor.suggestedDepreciationPct?.toDecimalPlaces(4).toString(),
      "29.3333",
      `${floor.floorLabel} suggestedDepreciationPct`,
    )
    assert.notEqual(
      floor.depreciationPct.toString(),
      floor.suggestedDepreciationPct?.toString(),
      "suggestion must never be auto-applied",
    )
  }
})

// ---------------------------------------------------------------- rounding

test("rounding rules", () => {
  eq(applyRounding(new Decimal("397157420"), "nearest_thousand"), "397157000", "nearest_thousand")
  eq(applyRounding(new Decimal("421419092.50"), "down_to_lakh"), "421400000", "down_to_lakh")
  eq(applyRounding(new Decimal("358190000"), "nearest_lakh"), "358200000", "nearest_lakh")
  eq(applyRounding(new Decimal("123.45"), "none"), "123.45", "none")
})

// ---------------------------------------------------------------- words

test("amountInWords: Indian numbering", () => {
  assert.equal(amountInWords(REPORTED.fairMarketValue), REPORTED.amountInWords)
  assert.equal(amountInWords(0), "Rupees zero only")
  assert.equal(amountInWords(100), "Rupees one hundred only")
  assert.equal(amountInWords(1500), "Rupees one thousand five hundred only")
  assert.equal(amountInWords(100000), "Rupees one lakh only")
  assert.equal(amountInWords(10000000), "Rupees one crore only")
  assert.equal(
    amountInWords("358190000"),
    "Rupees thirty five crore eighty one lakh ninety thousand only",
  )
  assert.equal(
    amountInWords("1234.50"),
    "Rupees one thousand two hundred thirty four and fifty paise only",
  )
  assert.equal(amountInWords("0.75"), "Rupees seventy five paise only")
  // Paise round half-up to 2dp; a report cannot print a fraction of a paisa.
  assert.equal(amountInWords("1.005"), "Rupees one and one paise only")
})

// ---------------------------------------------------------------- open questions
//
// These three do NOT reconcile against the signed report. The formulas are
// left alone deliberately. Each assertion below pins the ENGINE's behaviour so
// a regression is caught, and prints the delta against the report so the gap
// stays visible until the domain expert rules on it.

const OPEN: string[] = []

test("OPEN Q1 — guidelineValue: nearest_thousand does not reproduce the report", () => {
  eq(result.circle.guidelineValueRaw, "397157420", "guidelineValue (unrounded)")
  eq(result.circle.guidelineValue, "397157000", "guidelineValue (nearest_thousand)")

  const reported = new Decimal(REPORTED.guidelineValue)
  const delta = reported.minus(result.circle.guidelineValue)
  assert.equal(delta.toString(), "1000")
  OPEN.push(
    `Q1 guidelineValue: raw 397157420 | nearest_thousand -> ${result.circle.guidelineValue} | ` +
      `report says ${reported} | delta +${delta}\n` +
      `   Report is only reproducible by rounding UP to the thousand, or by a ` +
      `boundaryWallValue of 580-1580 that the fixture does not contain.`,
  )
})

test("OPEN Q2 — realisable/distress: report figures are not fmv x pct", () => {
  eq(result.market.realisableValue, "358190000", "realisableValue (fmv x 85%)")
  eq(result.market.distressValue, "316050000", "distressValue (fmv x 75%)")

  const rDelta = new Decimal(REPORTED.realisableValue).minus(result.market.realisableValue)
  const dDelta = new Decimal(REPORTED.distressValue).minus(result.market.distressValue)
  assert.equal(rDelta.toString(), "10000")
  assert.equal(dDelta.toString(), "-50000")

  OPEN.push(
    `Q2 realisableValue: computed ${result.market.realisableValue} | report ` +
      `${REPORTED.realisableValue} | delta +${rDelta}\n` +
      `   distressValue:   computed ${result.market.distressValue} | report ` +
      `${REPORTED.distressValue} | delta ${dDelta}\n` +
      `   No half-up rounding rule fits both. nearest_lakh gives 358200000 (matches) ` +
      `and 316100000 (does not). down_to_lakh gives 358100000 (does not) and ` +
      `316000000 (matches). Likely two separate manual roundings, not a rule.`,
  )
})

test("OPEN Q3 — parcel acres do not convert to the report's total area", () => {
  const sumAcres = PARCELS.reduce((a, p) => a.plus(new Decimal(p.areaValue)), new Decimal(0))
  eq(sumAcres, REPORTED.totalAcres, "sum of parcel acres")

  const exact = toSqmt(sumAcres, "acre")
  eq(exact, "7878.2177403072", "1.94675 acre in sqmt (exact constant)")

  const reported = new Decimal(REPORTED.totalPlotAreaSqmt)
  const delta = exact.minus(reported)
  // R1's tolerance is 0.05 sqmt; this is 4x that, so R1 will fire on the golden case.
  assert.ok(delta.abs().gt("0.05"), "expected the exact conversion to breach R1 tolerance")

  OPEN.push(
    `Q3 totalPlotAreaSqmt: 1.94675 acre x 4046.8564224 = ${exact} | report says ` +
      `${reported} | delta ${delta.toFixed(4)} sqmt (R1 tolerance is 0.05)\n` +
      `   The report's implied acre factor is ` +
      `${reported.div(sumAcres).toDecimalPlaces(4)}. Either the khasra acreages are ` +
      `rounded, or the firm uses a non-exact acre constant.\n` +
      `   Everything downstream uses the report's 7878.00, so no money figure is ` +
      `affected — but R1 fires on the firm's own signed report.`,
  )
})

test.after(() => {
  if (OPEN.length === 0) return
  console.log(
    `\n${"=".repeat(72)}\n` +
      `OPEN RECONCILIATION QUESTIONS — A.C. Brothers golden case\n` +
      `These are unresolved. Formulas were NOT adjusted to force a match.\n` +
      `${"=".repeat(72)}\n\n${OPEN.join("\n\n")}\n`,
  )
})
