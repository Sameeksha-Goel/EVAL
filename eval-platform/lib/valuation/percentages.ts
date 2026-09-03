/**
 * Resolution of the realisable / distress percentages used to derive
 * Realisable Value and Distress Value from the Fair Market Value.
 *
 * These percentages must NEVER be hardcoded at the call site. The order of
 * precedence is:
 *   1. per-case override  — valuation_inputs.realisable_pct / distress_pct
 *   2. firm default       — FirmSettings.realisablePct / distressPct
 *   3. hard fallback      — 0.85 / 0.75
 *
 * Firm/override values are stored as *percent* (e.g. 85). The hard fallbacks
 * are fractions. `toFraction` normalises both (values > 1 are treated as
 * percent, values <= 1 as already-fractional) so a resolved value is always a
 * fraction ready to multiply against the FMV.
 */

export const DEFAULT_REALISABLE_PCT = 0.85
export const DEFAULT_DISTRESS_PCT = 0.75

type PctInputs = { realisable_pct?: unknown; distress_pct?: unknown } | null | undefined
type PctSettings = { realisablePct?: unknown; distressPct?: unknown } | null | undefined

function toFraction(v: unknown): number | null {
  if (v === null || v === undefined) return null
  const n = typeof v === "number" ? v : Number((v as { toString(): string }).toString())
  if (!Number.isFinite(n) || n <= 0) return null
  return n > 1 ? n / 100 : n
}

export function resolveRealisablePct(inputs: PctInputs, settings: PctSettings): number {
  return (
    toFraction(inputs?.realisable_pct) ??
    toFraction(settings?.realisablePct) ??
    DEFAULT_REALISABLE_PCT
  )
}

export function resolveDistressPct(inputs: PctInputs, settings: PctSettings): number {
  return (
    toFraction(inputs?.distress_pct) ??
    toFraction(settings?.distressPct) ??
    DEFAULT_DISTRESS_PCT
  )
}
