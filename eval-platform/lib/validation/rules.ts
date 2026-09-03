/**
 * Reviewer-facing validation. Pure — no DB access; callers pass a snapshot.
 *
 * NOTHING HERE BLOCKS. These are findings surfaced next to the data so a human
 * decides. A real report can legitimately violate several of them (rounded
 * khasra areas, a deed that omits boundaries), so failing the save would be
 * wrong. Severity distinguishes "almost certainly a mistake" (error) from
 * "look at this" (warning).
 */
import { Decimal, toSqmt, UnitNotConfiguredError, type AreaUnit, type FirmUnitSettings } from "@/lib/units"

export type Severity = "error" | "warning"

export interface ValidationFinding {
  ruleId: string
  severity: Severity
  message: string
  expected: string | null
  actual: string | null
}

const d = (v: DecimalLike): Decimal => new Decimal(v.toString())
type DecimalLike = Decimal | string | number

/** Areas reconcile to 5 cm². Tighter than this and rounded source data trips it. */
const AREA_TOLERANCE = new Decimal("0.05")

function finding(
  ruleId: string,
  severity: Severity,
  message: string,
  expected: DecimalLike | string | null,
  actual: DecimalLike | string | null,
): ValidationFinding {
  return {
    ruleId,
    severity,
    message,
    expected: expected === null ? null : expected.toString(),
    actual: actual === null ? null : actual.toString(),
  }
}

// ------------------------------------------------------------------ input snapshot

export interface ParcelSnapshot {
  khasraNo?: string | null
  plotNo?: string | null
  areaValue: DecimalLike
  areaUnit: AreaUnit
  areaSqmt: DecimalLike
}

export interface FloorSnapshot {
  floorLabel: string
  plinthAreaSqmt: DecimalLike
  ageYears?: number | null
}

export interface FactSnapshot {
  fieldName: string
  fieldLabel?: string | null
  hasConflict: boolean
}

export interface RulesSettings extends FirmUnitSettings {
  buildingTotalLifeYears: number
}

export interface ValidationSnapshot {
  caseType: string
  totalPlotAreaSqmt?: DecimalLike | null
  roadWideningDeductionSqmt?: DecimalLike | null
  netPlotAreaSqmt?: DecimalLike | null
  adoptedExtentSqmt?: DecimalLike | null
  /** Extent as stated in the sale deed, if known. */
  deedExtentSqmt?: DecimalLike | null
  /** Extent measured on site, if known. */
  siteExtentSqmt?: DecimalLike | null
  parcels: ParcelSnapshot[]
  floors: FloorSnapshot[]
  /** Construction area used in the circle-rate section of the report. */
  circleRateConstructionAreaSqmt?: DecimalLike | null
  /** Future life recorded by the field staff, if any. */
  futureLifeYears?: number | null
  presentDocumentTypes: string[]
  facts: FactSnapshot[]
  firmSettings: RulesSettings
}

/** Document types a case type cannot be signed off without. */
export const REQUIRED_DOCUMENTS: Record<string, string[]> = {
  third_party_purchase: ["sale_deed", "map_certificate_written", "nec"],
  present_owner: ["sale_deed", "map_certificate_written"],
  small_house: ["sale_deed"],
  old_house: ["sale_deed", "map_certificate_written"],
}

// ------------------------------------------------------------------ rules

/** R1 — parcels must sum to the stated total plot area. */
export function r1ParcelSum(s: ValidationSnapshot): ValidationFinding[] {
  if (s.totalPlotAreaSqmt == null || s.parcels.length === 0) return []
  const sum = s.parcels.reduce((acc, p) => acc.plus(d(p.areaSqmt)), new Decimal(0))
  const total = d(s.totalPlotAreaSqmt)
  const delta = sum.minus(total).abs()
  if (delta.lte(AREA_TOLERANCE)) return []
  return [
    finding(
      "R1",
      "error",
      `Land parcels sum to ${sum.toFixed(4)} sqmt but the case total plot area is ` +
        `${total.toFixed(4)} sqmt (off by ${delta.toFixed(4)}).`,
      total.toFixed(4),
      sum.toFixed(4),
    ),
  ]
}

/** R2 — net = total - road widening. */
export function r2NetPlotArea(s: ValidationSnapshot): ValidationFinding[] {
  if (s.totalPlotAreaSqmt == null || s.netPlotAreaSqmt == null) return []
  const expected = d(s.totalPlotAreaSqmt).minus(d(s.roadWideningDeductionSqmt ?? 0))
  const actual = d(s.netPlotAreaSqmt)
  if (expected.minus(actual).abs().lte(AREA_TOLERANCE)) return []
  return [
    finding(
      "R2",
      "error",
      `Net plot area should be total (${d(s.totalPlotAreaSqmt).toFixed(4)}) minus road ` +
        `widening (${d(s.roadWideningDeductionSqmt ?? 0).toFixed(4)}).`,
      expected.toFixed(4),
      actual.toFixed(4),
    ),
  ]
}

/** R3 — floor plinth areas must equal the construction area used for circle rate. */
export function r3ConstructionArea(s: ValidationSnapshot): ValidationFinding[] {
  if (s.circleRateConstructionAreaSqmt == null || s.floors.length === 0) return []
  const sum = s.floors.reduce((acc, f) => acc.plus(d(f.plinthAreaSqmt)), new Decimal(0))
  const used = d(s.circleRateConstructionAreaSqmt)
  if (sum.minus(used).abs().lte(AREA_TOLERANCE)) return []
  return [
    finding(
      "R3",
      "error",
      `Floors sum to ${sum.toFixed(4)} sqmt but the circle-rate section uses ` +
        `${used.toFixed(4)} sqmt.`,
      sum.toFixed(4),
      used.toFixed(4),
    ),
  ]
}

/** R4 — adopted extent should be the lesser of deed and site when both are known. */
export function r4AdoptedExtent(s: ValidationSnapshot): ValidationFinding[] {
  if (s.deedExtentSqmt == null || s.siteExtentSqmt == null || s.adoptedExtentSqmt == null) return []
  const deed = d(s.deedExtentSqmt)
  const site = d(s.siteExtentSqmt)
  const expected = Decimal.min(deed, site)
  const actual = d(s.adoptedExtentSqmt)
  if (expected.minus(actual).abs().lte(AREA_TOLERANCE)) return []
  return [
    finding(
      "R4",
      "warning",
      `Adopted extent is ${actual.toFixed(4)} sqmt; the lesser of deed ` +
        `(${deed.toFixed(4)}) and site (${site.toFixed(4)}) is ${expected.toFixed(4)}. ` +
        `Confirm this is deliberate.`,
      expected.toFixed(4),
      actual.toFixed(4),
    ),
  ]
}

/**
 * R5 — each parcel's stored sqmt must match converting its stated value + unit.
 *
 * Compares FORWARD (value+unit -> sqmt), not backward as originally specced.
 * Backward comparison rounds to the source value's decimal places, so a parcel
 * stated as "1 acre" would accept any stored area within +/- half an acre. The
 * two directions are algebraically equivalent but only this one is numerically
 * useful. areaSqmt is written by toSqmt(), so the only legitimate difference is
 * DECIMAL(14,4) storage rounding.
 */
const CONVERSION_TOLERANCE = new Decimal("0.0001")

export function r5ParcelConversion(s: ValidationSnapshot): ValidationFinding[] {
  const out: ValidationFinding[] = []
  s.parcels.forEach((p, i) => {
    const label = p.khasraNo ?? p.plotNo ?? `#${i + 1}`
    const stated = d(p.areaValue)
    const stored = d(p.areaSqmt)

    let expected: Decimal
    try {
      expected = toSqmt(stated, p.areaUnit, s.firmSettings)
    } catch (e) {
      if (e instanceof UnitNotConfiguredError) {
        out.push(
          finding(
            "R5",
            "error",
            `Parcel ${label} is in ${p.areaUnit}, which this firm has not configured ` +
              `(FirmSettings.${e.settingsKey}). Its sqmt value cannot be verified.`,
            null,
            p.areaUnit,
          ),
        )
        return
      }
      throw e
    }

    const delta = expected.minus(stored).abs()
    if (delta.lte(CONVERSION_TOLERANCE)) return

    out.push(
      finding(
        "R5",
        "error",
        `Parcel ${label}: ${stated.toString()} ${p.areaUnit} converts to ` +
          `${expected.toFixed(4)} sqmt, but ${stored.toFixed(4)} sqmt is stored ` +
          `(off by ${delta.toFixed(4)}).`,
        expected.toFixed(4),
        stored.toFixed(4),
      ),
    )
  })
  return out
}

/** R6 — age + future life must equal the firm's total building life. */
export function r6BuildingLife(s: ValidationSnapshot): ValidationFinding[] {
  if (s.futureLifeYears == null) return []
  const total = s.firmSettings.buildingTotalLifeYears
  const out: ValidationFinding[] = []
  const ages = new Set(s.floors.map((f) => f.ageYears).filter((a): a is number => a != null))
  for (const age of ages) {
    if (age + s.futureLifeYears === total) continue
    out.push(
      finding(
        "R6",
        "warning",
        `Age ${age} + future life ${s.futureLifeYears} = ${age + s.futureLifeYears}, ` +
          `but the firm's total building life is ${total} years.`,
        String(total),
        String(age + s.futureLifeYears),
      ),
    )
  }
  return out
}

/** R7 — every document type required for this case type is present. */
export function r7RequiredDocuments(s: ValidationSnapshot): ValidationFinding[] {
  const required = REQUIRED_DOCUMENTS[s.caseType] ?? []
  const present = new Set(s.presentDocumentTypes)
  const missing = required.filter((t) => !present.has(t))
  if (missing.length === 0) return []
  return [
    finding(
      "R7",
      "error",
      `Case type "${s.caseType}" is missing required document(s): ${missing.join(", ")}.`,
      required.join(", "),
      s.presentDocumentTypes.join(", ") || "(none)",
    ),
  ]
}

/** R8 — no CaseFact may still be in conflict. */
export function r8UnresolvedConflicts(s: ValidationSnapshot): ValidationFinding[] {
  return s.facts
    .filter((f) => f.hasConflict)
    .map((f) =>
      finding(
        "R8",
        "error",
        `"${f.fieldLabel ?? f.fieldName}" has conflicting values across documents and ` +
          `has not been reconciled.`,
        "resolved",
        "conflict",
      ),
    )
}

const ALL = [
  r1ParcelSum,
  r2NetPlotArea,
  r3ConstructionArea,
  r4AdoptedExtent,
  r5ParcelConversion,
  r6BuildingLife,
  r7RequiredDocuments,
  r8UnresolvedConflicts,
]

export function runValidation(s: ValidationSnapshot): ValidationFinding[] {
  return ALL.flatMap((rule) => rule(s))
}
