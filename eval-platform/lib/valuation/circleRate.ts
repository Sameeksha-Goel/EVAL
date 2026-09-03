/**
 * Circle-rate rules. PURE. Turns site-visit road/park/lift flags + the igrsup
 * base rate into the APPLIED land circle rate and the applied construction
 * circle rate, which are stored on ValuationInput and read by the engine.
 *
 * Rules (Phase 8.5):
 *   - road basis "both" (faces main AND colony road) -> + internal road uplift (default 10%)
 *   - park_adjacent                                  -> + park uplift (default 10%)
 *   - has_lift                                       -> + lift_rate_add (flat ₹/sqmt)
 *   - construction circle rate = base × multiplier (default 1.5, by class)
 *
 * NOTE: the igrsup depreciation formula is deliberately NOT here — see
 * ValuationInput.depreciation_override and its TODO.
 */
import { Decimal } from "@/lib/units"

export type RoadBasis = "main" | "colony" | "both"

export interface CircleRateInput {
  baseLandCircleRate: Decimal | string | number
  roadBasis: RoadBasis
  parkAdjacent?: boolean
  hasLift?: boolean
  liftRateAdd?: Decimal | string | number | null
  internalRoadUpliftPct?: Decimal | string | number | null // default 10
  parkUpliftPct?: Decimal | string | number | null // default 10
  constructionBaseRate: Decimal | string | number
  constructionMultiplier?: Decimal | string | number | null // default 1.5
}

export interface CircleRateResult {
  adjustments: { reason: string; pct: string }[]
  totalUpliftPct: string
  /** base × (1 + Σuplift/100) + liftAdd */
  appliedLandCircleRate: string
  liftRateAdd: string
  /** base × multiplier */
  constructionCircleRate: string
}

const d = (v: Decimal | string | number | null | undefined, fallback = "0"): Decimal =>
  new Decimal((v ?? fallback).toString())

export function computeCircleRate(i: CircleRateInput): CircleRateResult {
  const base = d(i.baseLandCircleRate)
  const roadPct = i.roadBasis === "both" ? d(i.internalRoadUpliftPct, "10") : new Decimal(0)
  const parkPct = i.parkAdjacent ? d(i.parkUpliftPct, "10") : new Decimal(0)

  const adjustments: { reason: string; pct: string }[] = []
  if (roadPct.gt(0)) adjustments.push({ reason: "internal road uplift (faces both roads)", pct: roadPct.toString() })
  if (parkPct.gt(0)) adjustments.push({ reason: "park adjacent", pct: parkPct.toString() })

  const totalUplift = roadPct.plus(parkPct)
  const liftAdd = i.hasLift ? d(i.liftRateAdd) : new Decimal(0)
  const applied = base.times(new Decimal(1).plus(totalUplift.div(100))).plus(liftAdd)
  const construction = d(i.constructionBaseRate).times(d(i.constructionMultiplier, "1.5"))

  return {
    adjustments,
    totalUpliftPct: totalUplift.toString(),
    appliedLandCircleRate: applied.toFixed(2),
    liftRateAdd: liftAdd.toString(),
    constructionCircleRate: construction.toFixed(2),
  }
}
