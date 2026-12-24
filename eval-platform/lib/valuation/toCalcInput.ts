/**
 * PURE mapping: DB-shaped rows -> engine CalcInput. No Prisma, no I/O, so it
 * is unit-testable in isolation (see tests/valuation-adapter.test.ts).
 */
import type { CalcInput, LineItem, RoundingRule } from "@/lib/valuation/engine"
import { computeCircleRate } from "@/lib/valuation/circleRate"

type Num = number | string | { toString(): string } | null | undefined

/** [{ description, value }] JSON -> engine LineItem[]. Skips non-numeric rows. */
function items(json: unknown): LineItem[] {
  if (!Array.isArray(json)) return []
  return json.flatMap((item) => {
    if (item && typeof item === "object") {
      const value = Number((item as Record<string, unknown>).value)
      if (!Number.isNaN(value)) return [{ label: String((item as Record<string, unknown>).description ?? ""), value }]
    }
    return []
  })
}

function adjustments(json: unknown): { reason: string; pct: number }[] {
  if (!Array.isArray(json)) return []
  return json.flatMap((a) => {
    if (a && typeof a === "object") {
      const pct = Number((a as Record<string, unknown>).pct)
      if (!Number.isNaN(pct)) return [{ reason: String((a as Record<string, unknown>).reason ?? ""), pct }]
    }
    return []
  })
}

/** Bank-specific distress %: SBI 75, PNB 80. null = no bank rule, fall through to firm default. */
export function bankDistressPct(bankName: string | null | undefined): number | null {
  const b = (bankName ?? "").toLowerCase()
  if (b.includes("pnb") || b.includes("punjab national")) return 80
  if (b.includes("sbi") || b.includes("state bank")) return 75
  return null
}

/** Site-visit flags -> circle-rate uplifts (+10% both roads, +10% park), via circleRate.ts rules. */
export function siteVisitAdjustments(sv: AdapterRows["siteVisit"]): { reason: string; pct: number }[] {
  if (!sv) return []
  return computeCircleRate({
    baseLandCircleRate: 0,
    constructionBaseRate: 0,
    roadBasis: sv.faces_main_road && sv.faces_colony_road ? "both" : "main",
    parkAdjacent: sv.park_adjacent === true,
  }).adjustments.map((a) => ({ reason: a.reason, pct: Number(a.pct) }))
}

export interface AdapterRows {
  /** Case.bank_name; drives the bank distress default. */
  bankName?: string | null
  /** Latest site visit's circle-rate flags. */
  siteVisit?: { faces_main_road: boolean | null; faces_colony_road: boolean | null; park_adjacent: boolean | null } | null
  netPlotAreaSqmt: Num
  areaSqmtFallback: Num
  propertyNature: string | null
  vi: {
    applied_land_circle_rate: Num
    baseLandCircleRate: Num
    land_circle_rate: Num
    circleRateAdjustments: unknown
    construction_circle_rate: Num
    boundary_wall_value: Num
    adopted_land_rate: Num
    extra_items: unknown
    amenities: unknown
    miscellaneous: unknown
    services: unknown
    realisable_pct: Num
    distress_pct: Num
    depreciation_override: Num
  } | null
  floors: {
    floorLabel: string
    plinthAreaSqmt: Num
    ageYears: number | null
    replacementRate: Num
    depreciationPct: Num
  }[]
  settings: {
    realisablePct: Num
    distressPct: Num
    buildingTotalLifeYears: number
    guidelineRounding: string
    fmvRounding: string
    defaultRccRateResidential: Num
    defaultRccRateOther: Num
  } | null
}

/** First non-null wins for each percentage: per-case override -> firm -> hard default. */
export function toCalcInput(r: AdapterRows): CalcInput {
  const vi = r.vi
  const s = r.settings
  // Per-floor replacement rate default by property nature (firm setting -> hard default).
  const rccDefault =
    r.propertyNature === "residential"
      ? (s?.defaultRccRateResidential ?? 18000)
      : (s?.defaultRccRateOther ?? 17000)
  return {
    netPlotAreaSqmt: r.netPlotAreaSqmt ?? r.areaSqmtFallback ?? 0,
    // applied_land_circle_rate, when present, is final (uplift already in it).
    // Otherwise: manual adjustments if any were saved, else the site-visit flags.
    baseLandCircleRate: vi?.applied_land_circle_rate ?? vi?.baseLandCircleRate ?? vi?.land_circle_rate ?? 0,
    circleRateAdjustments:
      vi?.applied_land_circle_rate != null
        ? []
        : adjustments(vi?.circleRateAdjustments).length
          ? adjustments(vi?.circleRateAdjustments)
          : siteVisitAdjustments(r.siteVisit),
    constructionCircleRate: vi?.construction_circle_rate ?? 0,
    boundaryWallValue: vi?.boundary_wall_value ?? 0,
    adoptedLandRate: vi?.adopted_land_rate ?? 0,
    floors: r.floors.map((f) => ({
      floorLabel: f.floorLabel,
      plinthAreaSqmt: f.plinthAreaSqmt ?? 0,
      replacementRate: f.replacementRate ?? rccDefault,
      // Depreciation precedence: valuer override -> per-floor entry -> NONE.
      // The igrsup formula is not yet available; no depreciation is invented.
      depreciationPct: vi?.depreciation_override ?? f.depreciationPct ?? 0,
      ageYears: f.ageYears ?? null,
    })),
    extraItems: items(vi?.extra_items),
    amenities: items(vi?.amenities),
    miscellaneous: items(vi?.miscellaneous),
    services: items(vi?.services),
    firmSettings: {
      realisablePct: vi?.realisable_pct ?? s?.realisablePct ?? 85,
      // Per-case override -> bank rule (SBI 75 / PNB 80) -> firm default.
      distressPct: vi?.distress_pct ?? bankDistressPct(r.bankName) ?? s?.distressPct ?? 75,
      buildingTotalLifeYears: s?.buildingTotalLifeYears ?? 75,
      guidelineRounding: (s?.guidelineRounding as RoundingRule) ?? "nearest_thousand",
      fmvRounding: (s?.fmvRounding as RoundingRule) ?? "nearest_lakh",
    },
  }
}
