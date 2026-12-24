/**
 * Prisma wrapper around the pure engine. Fetches a case's rows, runs the
 * engine, persists ValuationResult, returns the full CalcResult.
 *
 * Replaces lib/reports/calculate.ts (float math, 2 fixed floors,
 * auto-depreciation, no circle-rate adjustments). Pure mapping lives in
 * ./toCalcInput; the engine in ./engine.
 */
import { prisma } from "@/lib/db/prisma"
import { valuate, type CalcResult } from "@/lib/valuation/engine"
import { toCalcInput, type AdapterRows } from "@/lib/valuation/toCalcInput"

const n = (v: { toNumber(): number }): number => v.toNumber()

/** Flat shape the valuation-form + report readers still expect (2-floor legacy view). */
export function toFlatResults(r: CalcResult) {
  const gf = r.market.floors.find((f) => /g\.?\s*f/i.test(f.floorLabel))
  const ff = r.market.floors.find((f) => /f\.?\s*f/i.test(f.floorLabel))
  return {
    circle_land_value: n(r.circle.landValue),
    circle_building_value: n(r.circle.buildingValue),
    circle_boundary_value: n(r.circle.boundaryWallValue),
    guideline_value: n(r.circle.guidelineValue),
    market_land_value: n(r.market.landValue),
    gf_net: gf ? n(gf.netValue) : 0,
    ff_net: ff ? n(ff.netValue) : 0,
    extra_items_total: n(r.market.extraItemsTotal),
    amenities_total: n(r.market.amenitiesTotal),
    miscellaneous_total: n(r.market.miscellaneousTotal),
    total_market_value: n(r.market.totalMarketValue),
    fair_market_value: n(r.market.fairMarketValue),
    realisable_value: n(r.market.realisableValue),
    distress_value: n(r.market.distressValue),
  }
}

/** Fetch rows, run the engine, persist ValuationResult, return the full CalcResult. */
export async function runValuation(caseId: string): Promise<CalcResult> {
  const c = await prisma.case.findUniqueOrThrow({
    where: { id: caseId },
    include: { firm: { include: { settings: true } } },
  })
  const [vi, floors, siteVisit] = await Promise.all([
    prisma.valuationInput.findFirst({ where: { case_id: caseId }, orderBy: { created_at: "desc" } }),
    prisma.buildingFloor.findMany({ where: { caseId }, orderBy: { sortOrder: "asc" } }),
    prisma.siteVisit.findFirst({
      where: { case_id: caseId },
      orderBy: { created_at: "desc" },
      select: { faces_main_road: true, faces_colony_road: true, park_adjacent: true },
    }),
  ])

  const input = toCalcInput({
    bankName: c.bank_name,
    siteVisit,
    netPlotAreaSqmt: c.netPlotAreaSqmt,
    areaSqmtFallback: c.area_sqmt,
    propertyNature: c.property_nature,
    vi: vi as AdapterRows["vi"],
    floors,
    settings: c.firm.settings,
  })
  const result = valuate(input)
  const flat = toFlatResults(result)

  await prisma.valuationResult.create({
    data: {
      case_id: caseId,
      circle_land_value: flat.circle_land_value,
      circle_building_value: flat.circle_building_value,
      circle_boundary_value: flat.circle_boundary_value,
      guideline_value: flat.guideline_value,
      market_land_value: flat.market_land_value,
      market_gf_value: flat.gf_net,
      market_ff_value: flat.ff_net,
      market_services_value: n(result.market.servicesTotal),
      total_market_value: flat.total_market_value,
      fair_market_value: flat.fair_market_value,
      realisable_value: flat.realisable_value,
      distress_value: flat.distress_value,
      // Full per-floor working (Decimals serialise to strings) for audit + the step-9 report.
      calculation_inputs: JSON.parse(JSON.stringify({ input, result })),
    },
  })
  return result
}
