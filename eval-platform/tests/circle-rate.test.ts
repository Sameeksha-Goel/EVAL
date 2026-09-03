import test from "node:test"
import assert from "node:assert/strict"
import { computeCircleRate } from "@/lib/valuation/circleRate"

test("road=both adds internal road uplift; construction × 1.5", () => {
  const r = computeCircleRate({ baseLandCircleRate: 30000, roadBasis: "both", constructionBaseRate: 17000 })
  assert.equal(r.appliedLandCircleRate, "33000.00") // 30000 × 1.10
  assert.equal(r.constructionCircleRate, "25500.00") // 17000 × 1.5
  assert.equal(r.adjustments.length, 1)
})

test("main road: no uplift", () => {
  const r = computeCircleRate({ baseLandCircleRate: 41000, roadBasis: "main", constructionBaseRate: 18000 })
  assert.equal(r.appliedLandCircleRate, "41000.00")
  assert.equal(r.adjustments.length, 0)
})

test("both + park + lift are additive; lift is a flat add", () => {
  const r = computeCircleRate({
    baseLandCircleRate: 41000, roadBasis: "both", parkAdjacent: true,
    hasLift: true, liftRateAdd: 500, constructionBaseRate: 18000,
  })
  // 41000 × (1 + 0.20) + 500 = 49200 + 500
  assert.equal(r.appliedLandCircleRate, "49700.00")
  assert.equal(r.totalUpliftPct, "20")
  assert.equal(r.adjustments.length, 2)
})
