import { prisma } from "@/lib/db/prisma"
import { parseItems } from "@/lib/reports/generate-html"
import { resolveRealisablePct, resolveDistressPct } from "@/lib/valuation/percentages"

function roundToNearest(n: number, nearest: number): number {
  return Math.round(n / nearest) * nearest
}

export interface ValuationCalculation {
  circle_land_value: number
  circle_building_value: number
  circle_boundary_value: number
  guideline_value: number
  age: number
  gf_replacement: number
  gf_depreciation: number
  gf_net: number
  ff_replacement: number
  ff_depreciation: number
  ff_net: number
  market_land_value: number
  extra_items_total: number
  amenities_total: number
  miscellaneous_total: number
  total_market_value: number
  fair_market_value: number
  realisable_value: number
  distress_value: number
}

export async function calculateValuation(caseId: string): Promise<ValuationCalculation> {
  const [c, siteVisit, inputs] = await Promise.all([
    prisma.case.findUniqueOrThrow({ where: { id: caseId }, include: { firm: { include: { settings: true } } } }),
    prisma.siteVisit.findFirst({ where: { case_id: caseId } }),
    prisma.valuationInput.findFirst({ where: { case_id: caseId }, orderBy: { created_at: "desc" } }),
  ])

  if (!inputs) throw new Error("No valuation inputs found for this case")

  const areaSqmt = c.area_sqmt ?? 0
  const landCircleRate = inputs.land_circle_rate ?? 0
  const constructionCircleRate = inputs.construction_circle_rate ?? 0
  const adoptedLandRate = inputs.adopted_land_rate ?? 0
  const gfConstructionRate = inputs.gf_construction_rate ?? 0
  const ffConstructionRate = inputs.ff_construction_rate ?? 0
  const boundaryWallValue = inputs.boundary_wall_value ?? 0
  const gfPlinthSqmt = siteVisit?.gf_plinth_sqmt ?? 0
  const ffPlinthSqmt = siteVisit?.ff_plinth_sqmt ?? 0
  const yearBuilt = siteVisit?.year_built ?? new Date().getFullYear()
  const futureLifeYrs = siteVisit?.future_life_yrs ?? 60
  const floorsCount = siteVisit?.floors_count ?? 1

  // Circle rate method
  const circle_land_value = areaSqmt * landCircleRate
  const circle_building_value =
    gfPlinthSqmt * constructionCircleRate +
    ffPlinthSqmt * constructionCircleRate * 0.9
  const circle_boundary_value = boundaryWallValue
  const guideline_value = circle_land_value + circle_building_value + circle_boundary_value

  // Market rate method
  const age = new Date().getFullYear() - yearBuilt
  const gf_replacement = gfPlinthSqmt * gfConstructionRate
  const gf_depreciation = futureLifeYrs > 0 ? gf_replacement * (age / futureLifeYrs) * 0.667 : 0
  const gf_net = Math.max(0, gf_replacement - gf_depreciation)

  let ff_replacement = 0
  let ff_depreciation = 0
  let ff_net = 0
  if (floorsCount >= 2) {
    ff_replacement = ffPlinthSqmt * ffConstructionRate
    ff_depreciation = futureLifeYrs > 0 ? ff_replacement * (age / futureLifeYrs) * 0.667 : 0
    ff_net = Math.max(0, ff_replacement - ff_depreciation)
  }

  const market_land_value = areaSqmt * adoptedLandRate

  const extraItems = parseItems(inputs.extra_items)
  const amenitiesItems = parseItems(inputs.amenities)
  const miscItems = parseItems(inputs.miscellaneous)
  const extra_items_total = extraItems.reduce((s, i) => s + i.value, 0)
  const amenities_total = amenitiesItems.reduce((s, i) => s + i.value, 0)
  const miscellaneous_total = miscItems.reduce((s, i) => s + i.value, 0)

  const total_market_value =
    market_land_value + gf_net + ff_net + boundaryWallValue +
    extra_items_total + amenities_total + miscellaneous_total

  const fair_market_value = roundToNearest(total_market_value, 10000)
  // Percentages are never hardcoded: per-case override (valuation_inputs) wins,
  // then firm default (FirmSettings), then 0.85 / 0.75.
  const realisablePct = resolveRealisablePct(inputs, c.firm.settings)
  const distressPct = resolveDistressPct(inputs, c.firm.settings)
  const realisable_value = fair_market_value * realisablePct
  const distress_value = fair_market_value * distressPct

  await prisma.valuationResult.create({
    data: {
      case_id: caseId,
      circle_land_value,
      circle_building_value,
      circle_boundary_value,
      guideline_value,
      market_land_value,
      market_gf_value: gf_net,
      market_ff_value: ff_net,
      total_market_value,
      fair_market_value,
      realisable_value,
      distress_value,
      calculation_inputs: {
        areaSqmt, landCircleRate, constructionCircleRate, adoptedLandRate,
        gfConstructionRate, ffConstructionRate, boundaryWallValue,
        gfPlinthSqmt, ffPlinthSqmt, yearBuilt, futureLifeYrs, floorsCount, age,
      },
    },
  })

  return {
    circle_land_value, circle_building_value, circle_boundary_value, guideline_value,
    age, gf_replacement, gf_depreciation, gf_net,
    ff_replacement, ff_depreciation, ff_net,
    market_land_value, extra_items_total, amenities_total, miscellaneous_total,
    total_market_value, fair_market_value, realisable_value, distress_value,
  }
}
