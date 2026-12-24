/**
 * Valuation engine. PURE — no Prisma, no I/O, no `new Date()`, no globals.
 * Every intermediate is returned so a report can show its working and an
 * auditor can retrace any figure.
 *
 * Two rules this module exists to enforce:
 *   1. No percentage is a constant. realisable/distress/depreciation all come
 *      from FirmSettings or from the valuer, never from source.
 *   2. Depreciation is an INPUT (valuer judgment). The straight-line figure is
 *      returned as `suggestedDepreciationPct` for display beside the input and
 *      is never applied automatically.
 */
import { Decimal } from "@/lib/units"

export type DecimalLike = Decimal | string | number

export type RoundingRule =
  | "none"
  | "nearest_thousand"
  | "nearest_lakh"
  | "down_to_lakh"
  | "nearest_ten_thousand"

const d = (v: DecimalLike): Decimal => new Decimal(v.toString())
const ZERO = new Decimal(0)

/** Rounding is commercial half-up, not banker's, unless a rule says otherwise. */
function roundToMultiple(value: Decimal, multiple: string, mode: Decimal.Rounding = Decimal.ROUND_HALF_UP): Decimal {
  return value.div(multiple).toDecimalPlaces(0, mode).times(multiple)
}

export function applyRounding(value: Decimal, rule: RoundingRule): Decimal {
  switch (rule) {
    case "none":
      return value
    case "nearest_thousand":
      return roundToMultiple(value, "1000")
    case "nearest_ten_thousand":
      return roundToMultiple(value, "10000")
    case "nearest_lakh":
      // Valuer-confirmed: an exact half lakh rounds DOWN (x.50 lakh -> x lakh).
      return roundToMultiple(value, "100000", Decimal.ROUND_HALF_DOWN)
    case "down_to_lakh":
      return value.div("100000").floor().times("100000")
  }
}

// ------------------------------------------------------------------ inputs

export interface LineItem {
  label: string
  value: DecimalLike
}

export interface FloorInput {
  /** "Basement", "G.F.", "F.F.", "Mumty" */
  floorLabel: string
  plinthAreaSqmt: DecimalLike
  /** Per sqmt, valuer judgment. */
  replacementRate: DecimalLike
  /** Valuer judgment. NOT derived from age. */
  depreciationPct: DecimalLike
  ageYears?: number | null
}

export interface CircleRateAdjustment {
  reason: string
  pct: DecimalLike
}

/** Structural subset of FirmSettings the engine needs. */
export interface CalcFirmSettings {
  realisablePct: DecimalLike
  distressPct: DecimalLike
  buildingTotalLifeYears: number
  guidelineRounding: RoundingRule
  fmvRounding: RoundingRule
}

export interface CalcInput {
  /** totalPlotArea - roadWideningDeduction. Already net. */
  netPlotAreaSqmt: DecimalLike
  /** Circle-rate method. */
  baseLandCircleRate: DecimalLike
  circleRateAdjustments?: CircleRateAdjustment[]
  constructionCircleRate: DecimalLike
  boundaryWallValue?: DecimalLike
  /** Market method. */
  adoptedLandRate: DecimalLike
  floors: FloorInput[]
  extraItems?: LineItem[]
  amenities?: LineItem[]
  miscellaneous?: LineItem[]
  services?: LineItem[]
  firmSettings: CalcFirmSettings
}

// ------------------------------------------------------------------ outputs

export interface CircleRateResult {
  effectiveLandRate: Decimal
  totalAdjustmentPct: Decimal
  landValue: Decimal
  constructionArea: Decimal
  buildingValue: Decimal
  boundaryWallValue: Decimal
  guidelineValueRaw: Decimal
  guidelineValue: Decimal
}

export interface FloorResult {
  floorLabel: string
  plinthAreaSqmt: Decimal
  replacementRate: Decimal
  replacement: Decimal
  depreciationPct: Decimal
  depreciation: Decimal
  netValue: Decimal
  /** (age / totalLife) * 100. DISPLAY ONLY — never auto-applied. */
  suggestedDepreciationPct: Decimal | null
}

export interface MarketRateResult {
  landValue: Decimal
  floors: FloorResult[]
  buildingValue: Decimal
  extraItemsTotal: Decimal
  amenitiesTotal: Decimal
  miscellaneousTotal: Decimal
  servicesTotal: Decimal
  totalMarketValue: Decimal
  fairMarketValue: Decimal
  realisableValue: Decimal
  distressValue: Decimal
}

export interface CalcResult {
  circle: CircleRateResult
  market: MarketRateResult
}

// ------------------------------------------------------------------ helpers

export function sumItems(items: LineItem[] | undefined): Decimal {
  return (items ?? []).reduce((acc, i) => acc.plus(d(i.value)), ZERO)
}

function constructionArea(floors: FloorInput[]): Decimal {
  return floors.reduce((acc, f) => acc.plus(d(f.plinthAreaSqmt)), ZERO)
}

// ------------------------------------------------------------------ circle rate

export function circleRateValuation(input: CalcInput): CircleRateResult {
  const totalAdjustmentPct = (input.circleRateAdjustments ?? []).reduce(
    (acc, a) => acc.plus(d(a.pct)),
    ZERO,
  )

  const effectiveLandRate = d(input.baseLandCircleRate).times(
    new Decimal(1).plus(totalAdjustmentPct.div(100)),
  )

  const landValue = d(input.netPlotAreaSqmt).times(effectiveLandRate)
  const area = constructionArea(input.floors)
  const buildingValue = area.times(d(input.constructionCircleRate))
  const boundaryWallValue = d(input.boundaryWallValue ?? 0)

  const guidelineValueRaw = landValue.plus(buildingValue).plus(boundaryWallValue)

  return {
    effectiveLandRate,
    totalAdjustmentPct,
    landValue,
    constructionArea: area,
    buildingValue,
    boundaryWallValue,
    guidelineValueRaw,
    guidelineValue: applyRounding(guidelineValueRaw, input.firmSettings.guidelineRounding),
  }
}

// ------------------------------------------------------------------ market rate

export function marketRateValuation(input: CalcInput): MarketRateResult {
  const { firmSettings } = input
  const totalLife = firmSettings.buildingTotalLifeYears

  const landValue = d(input.netPlotAreaSqmt).times(d(input.adoptedLandRate))

  const floors: FloorResult[] = input.floors.map((f) => {
    const plinthAreaSqmt = d(f.plinthAreaSqmt)
    const replacementRate = d(f.replacementRate)
    const depreciationPct = d(f.depreciationPct)

    const replacement = plinthAreaSqmt.times(replacementRate)
    const depreciation = replacement.times(depreciationPct.div(100))

    return {
      floorLabel: f.floorLabel,
      plinthAreaSqmt,
      replacementRate,
      replacement,
      depreciationPct,
      depreciation,
      netValue: replacement.minus(depreciation),
      suggestedDepreciationPct:
        f.ageYears != null && totalLife > 0
          ? new Decimal(f.ageYears).div(totalLife).times(100)
          : null,
    }
  })

  const buildingValue = floors.reduce((acc, f) => acc.plus(f.netValue), ZERO)
  const extraItemsTotal = sumItems(input.extraItems)
  const amenitiesTotal = sumItems(input.amenities)
  const miscellaneousTotal = sumItems(input.miscellaneous)
  const servicesTotal = sumItems(input.services)

  const totalMarketValue = landValue
    .plus(buildingValue)
    .plus(extraItemsTotal)
    .plus(amenitiesTotal)
    .plus(miscellaneousTotal)
    .plus(servicesTotal)

  const fairMarketValue = applyRounding(totalMarketValue, firmSettings.fmvRounding)

  return {
    landValue,
    floors,
    buildingValue,
    extraItemsTotal,
    amenitiesTotal,
    miscellaneousTotal,
    servicesTotal,
    totalMarketValue,
    fairMarketValue,
    // Same rounding rule as the FMV (valuer-confirmed: all three final values).
    realisableValue: applyRounding(fairMarketValue.times(d(firmSettings.realisablePct)).div(100), firmSettings.fmvRounding),
    distressValue: applyRounding(fairMarketValue.times(d(firmSettings.distressPct)).div(100), firmSettings.fmvRounding),
  }
}

export function valuate(input: CalcInput): CalcResult {
  return {
    circle: circleRateValuation(input),
    market: marketRateValuation(input),
  }
}
