/**
 * PURE mapping: DB-shaped rows -> engine CalcInput. No Prisma, no I/O, so it
 * is unit-testable in isolation (see tests/valuation-adapter.test.ts).
 */
import type { CalcInput, LineItem, RoundingRule } from "@/lib/valuation/engine"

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

export interface AdapterRows {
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
    // circleRate.ts already applied road/park/lift into applied_land_circle_rate;
    // when present it is final, so no further engine adjustment.
    baseLandCircleRate: vi?.applied_land_circle_rate ?? vi?.baseLandCircleRate ?? vi?.land_circle_rate ?? 0,
    circleRateAdjustments: vi?.applied_land_circle_rate != null ? [] : adjustments(vi?.circleRateAdjustments),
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
      distressPct: vi?.distress_pct ?? s?.distressPct ?? 75,
      buildingTotalLifeYears: s?.buildingTotalLifeYears ?? 75,
      guidelineRounding: (s?.guidelineRounding as RoundingRule) ?? "nearest_thousand",
      fmvRounding: (s?.fmvRounding as RoundingRule) ?? "down_to_lakh",
    },
  }
}
