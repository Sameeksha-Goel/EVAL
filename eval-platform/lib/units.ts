/**
 * Area unit conversion. Pure — no DB access, no I/O.
 *
 * Every value is a Decimal. No JS floats touch an area or a money figure.
 *
 * Decimal is re-exported from here so the rest of the valuation stack has a
 * single import point and cannot accidentally mix decimal implementations.
 * It is decimal.js, vendored inside @prisma/client's runtime — importing it
 * pulls in no database connection and adds no dependency.
 */
import { Decimal } from "@prisma/client/runtime/client"

export { Decimal }

export type AreaUnit =
  | "sqmt"
  | "sqft"
  | "sqyd"
  | "acre"
  | "hectare"
  | "bigha"
  | "biswa"
  | "biswansi"

/** Units with a fixed, internationally defined conversion. */
export const SQMT_PER = {
  sqmt: new Decimal(1),
  sqft: new Decimal("0.09290304"),
  sqyd: new Decimal("0.83612736"),
  acre: new Decimal("4046.8564224"),
  hectare: new Decimal("10000"),
} as const

export type FixedUnit = keyof typeof SQMT_PER
export type RegionUnit = "bigha" | "biswa" | "biswansi"

/**
 * Bigha / biswa / biswansi have no single definition — they differ by state and
 * sometimes by district. They MUST come from the firm's settings. There is no
 * default and no fallback: a wrong bigha silently produces a wrong valuation.
 */
const SETTINGS_KEY: Record<RegionUnit, keyof FirmUnitSettings> = {
  bigha: "bighaToSqmt",
  biswa: "biswaToSqmt",
  biswansi: "biswansiToSqmt",
}

/** Structural subset of FirmSettings — accepts a Prisma row or a test fixture. */
export interface FirmUnitSettings {
  bighaToSqmt?: Decimal | string | number | null
  biswaToSqmt?: Decimal | string | number | null
  biswansiToSqmt?: Decimal | string | number | null
}

/** Thrown when a region-specific unit is used but the firm has not defined it. */
export class UnitNotConfiguredError extends Error {
  readonly unit: RegionUnit
  readonly settingsKey: string

  constructor(unit: RegionUnit) {
    const key = SETTINGS_KEY[unit]
    super(
      `Unit "${unit}" is region-specific and this firm has not configured it. ` +
        `Set FirmSettings.${key} to the sqmt equivalent for this firm's region. ` +
        `Refusing to guess.`,
    )
    this.name = "UnitNotConfiguredError"
    this.unit = unit
    this.settingsKey = key
  }
}

function isRegionUnit(unit: AreaUnit): unit is RegionUnit {
  return unit === "bigha" || unit === "biswa" || unit === "biswansi"
}

/** sqmt in one `unit`. Throws UnitNotConfiguredError for unconfigured region units. */
export function sqmtPerUnit(unit: AreaUnit, firmSettings?: FirmUnitSettings): Decimal {
  if (!isRegionUnit(unit)) return SQMT_PER[unit]

  const raw = firmSettings?.[SETTINGS_KEY[unit]]
  if (raw === null || raw === undefined || raw === "") throw new UnitNotConfiguredError(unit)

  const factor = new Decimal(raw.toString())
  if (!factor.isFinite() || factor.lte(0)) throw new UnitNotConfiguredError(unit)
  return factor
}

export function toSqmt(
  value: Decimal | string | number,
  unit: AreaUnit,
  firmSettings?: FirmUnitSettings,
): Decimal {
  return new Decimal(value.toString()).times(sqmtPerUnit(unit, firmSettings))
}

export function fromSqmt(
  sqmt: Decimal | string | number,
  unit: AreaUnit,
  firmSettings?: FirmUnitSettings,
): Decimal {
  return new Decimal(sqmt.toString()).div(sqmtPerUnit(unit, firmSettings))
}
