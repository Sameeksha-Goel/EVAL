import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"
import { ValuationForm, type DetailResults } from "@/components/valuation/valuation-form"
import { FIRM_ACRE_SQMT } from "@/lib/valuation/acre"

/** Extracted fields (map drawing / map certificate) that prefill the map details card. */
const MAP_FIELDS = [
  "total_plot_area_from_map", "road_widening_area", "approved_map_no", "approved_map_date",
  "permit_no", "permit_date", "compounded_map_no", "compounded_map_date", "authority_name",
]

/** Rebuild the per-floor working from the stored engine snapshot (Decimals were saved as strings). */
function detailFromSnapshot(snapshot: unknown): DetailResults | null {
  const r = (snapshot as { result?: { circle?: Record<string, unknown>; market?: { floors?: Record<string, unknown>[] } } })
    ?.result
  if (!r?.circle || !Array.isArray(r.market?.floors)) return null
  const num = (v: unknown) => Number(v ?? 0)
  return {
    effective_land_circle_rate: num(r.circle.effectiveLandRate),
    construction_area: num(r.circle.constructionArea),
    floors: r.market.floors.map((f) => ({
      floorLabel: String(f.floorLabel ?? ""),
      plinthAreaSqmt: num(f.plinthAreaSqmt),
      replacementRate: num(f.replacementRate),
      replacement: num(f.replacement),
      depreciationPct: num(f.depreciationPct),
      netValue: num(f.netValue),
      suggestedDepreciationPct: f.suggestedDepreciationPct == null ? null : num(f.suggestedDepreciationPct),
    })),
  }
}

export default async function ValuationPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: caseId } = await params
  const session = await auth()
  if (!session) return null

  const c = await prisma.case.findUnique({
    where: { id: caseId },
    select: {
      id: true,
      firm_id: true,
      case_number: true,
      area_sqmt: true,
      netPlotAreaSqmt: true,
      mapPlotAreaSqmt: true,
      roadWideningDeductionSqmt: true,
      approved_map_no: true,
      approved_map_date: true,
      compounded_map_no: true,
      compounded_map_date: true,
      map_authority: true,
      date_valuation: true,
      owner_mobile: true,
      firm: { select: { settings: { select: { realisablePct: true, distressPct: true } } } },
    },
  })

  if (!c || c.firm_id !== session.user.firm_id) {
    return (
      <div className="text-center py-24">
        <p className="text-gray-500 text-sm">Case not found.</p>
        <Link href="/cases" className="mt-4 inline-block text-sm text-blue-600 hover:underline">
          ← Back to Cases
        </Link>
      </div>
    )
  }

  const [siteVisit, inputs, dbResults, savedFloors, mapFields, parcels] = await Promise.all([
    prisma.siteVisit.findFirst({
      where: { case_id: caseId },
      select: {
        gf_plinth_sqmt: true,
        ff_plinth_sqmt: true,
        year_built: true,
        future_life_yrs: true,
      },
    }),
    prisma.valuationInput.findFirst({
      where: { case_id: caseId },
      orderBy: { created_at: "desc" },
    }),
    prisma.valuationResult.findFirst({
      where: { case_id: caseId },
      orderBy: { calculated_at: "desc" },
    }),
    prisma.buildingFloor.findMany({ where: { caseId }, orderBy: { sortOrder: "asc" } }),
    prisma.extractedField.findMany({
      where: { case_id: caseId, field_name: { in: MAP_FIELDS } },
      select: { field_name: true, field_value: true, verified_value: true },
    }),
    prisma.landParcel.findMany({ where: { caseId }, orderBy: { sortOrder: "asc" } }),
  ])
  const initialParcels = parcels.map((p) => ({
    deedNo: p.deedNo ?? "",
    owner: p.ownerNames.join(" & "),
    khasraNo: p.khasraNo ?? p.plotNo ?? "",
    acres: p.areaUnit === "acre" ? p.areaValue.toString() : (p.areaSqmt.toNumber() / FIRM_ACRE_SQMT).toFixed(4),
  }))

  // Map details: saved case value first, else what extraction read (reviewed value wins).
  const ex = (name: string) => {
    const f = mapFields.find((x) => x.field_name === name)
    return (f?.verified_value ?? f?.field_value ?? "").trim()
  }
  const dot = (d: string) => d.replace(/\//g, ".")
  const initialMap = {
    map_plot_area_sqmt: c.mapPlotAreaSqmt?.toString() ?? ex("total_plot_area_from_map"),
    road_widening_sqmt:
      c.mapPlotAreaSqmt != null ? (c.roadWideningDeductionSqmt?.toString() ?? "") : ex("road_widening_area"),
    approved_map_no: c.approved_map_no ?? (ex("approved_map_no") || ex("permit_no")),
    approved_map_date: c.approved_map_date ?? dot(ex("approved_map_date") || ex("permit_date")),
    compounded_map_no: c.compounded_map_no ?? ex("compounded_map_no"),
    compounded_map_date: c.compounded_map_date ?? dot(ex("compounded_map_date")),
    map_authority: c.map_authority ?? ex("authority_name"),
    date_valuation: c.date_valuation ? c.date_valuation.toISOString().slice(0, 10) : "",
    owner_mobile: c.owner_mobile ?? "",
  }

  // Engine reads BuildingFloor rows. Until a case has some, pre-fill from the
  // legacy site-visit plinth areas + GF/FF rates so the valuer only reviews.
  const age =
    siteVisit?.year_built != null ? Math.max(0, new Date().getFullYear() - siteVisit.year_built) : null
  const initialFloors =
    savedFloors.length > 0
      ? savedFloors.map((f) => ({
          floorLabel: f.floorLabel,
          plinthAreaSqmt: f.plinthAreaSqmt.toNumber(),
          replacementRate: f.replacementRate.toNumber(),
          depreciationPct: f.depreciationPct.toNumber(),
          ageYears: f.ageYears,
        }))
      : [
          { label: "G.F.", area: siteVisit?.gf_plinth_sqmt, rate: inputs?.gf_construction_rate },
          { label: "F.F.", area: siteVisit?.ff_plinth_sqmt, rate: inputs?.ff_construction_rate },
        ]
          .filter((f) => f.area != null && f.area > 0)
          .map((f) => ({
            floorLabel: f.label,
            plinthAreaSqmt: f.area as number,
            replacementRate: f.rate ?? null,
            depreciationPct: inputs?.depreciation_override?.toNumber() ?? 0,
            ageYears: age,
          }))
  const floorsArePrefilled = savedFloors.length === 0 && initialFloors.length > 0

  const initialResults = dbResults
    ? {
        circle_land_value: dbResults.circle_land_value,
        circle_building_value: dbResults.circle_building_value,
        circle_boundary_value: dbResults.circle_boundary_value,
        guideline_value: dbResults.guideline_value,
        market_land_value: dbResults.market_land_value,
        gf_net: dbResults.market_gf_value,
        ff_net: dbResults.market_ff_value,
        total_market_value: dbResults.total_market_value,
        fair_market_value: dbResults.fair_market_value,
        realisable_value: dbResults.realisable_value,
        distress_value: dbResults.distress_value,
        extra_items_total: null,
        amenities_total: null,
        miscellaneous_total: null,
      }
    : null

  const initialInputs = inputs
    ? {
        land_circle_rate: inputs.land_circle_rate,
        circle_rate_ref: inputs.circle_rate_ref,
        circle_rate_locality: inputs.circle_rate_locality,
        tin_shed_circle_rate: inputs.tin_shed_circle_rate?.toNumber() ?? null,
        adopted_land_rate: inputs.adopted_land_rate,
        market_rate_basis: inputs.market_rate_basis,
        construction_circle_rate: inputs.construction_circle_rate,
        construction_class: inputs.construction_class,
        gf_construction_rate: inputs.gf_construction_rate,
        ff_construction_rate: inputs.ff_construction_rate,
        boundary_wall_value: inputs.boundary_wall_value,
        depreciation_override: inputs.depreciation_override?.toNumber() ?? null,
        comparable_found: inputs.comparable_found,
        extra_items: inputs.extra_items,
        amenities: inputs.amenities,
        miscellaneous: inputs.miscellaneous,
      }
    : null

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <Link href={`/cases/${caseId}`} className="hover:text-gray-700">
            ← Back to Case
          </Link>
          <span>·</span>
          <Link
            href={`/cases/${caseId}/report`}
            className="text-blue-600 hover:underline"
          >
            Generate Report →
          </Link>
        </div>
      </div>

      <ValuationForm
        caseId={caseId}
        caseNumber={c.case_number}
        initialDetail={dbResults ? detailFromSnapshot(dbResults.calculation_inputs) : null}
        initialMap={initialMap}
        initialParcels={initialParcels}
        initialNetPlotArea={c.netPlotAreaSqmt?.toNumber() ?? c.area_sqmt ?? null}
        initialFloors={initialFloors}
        floorsArePrefilled={floorsArePrefilled}
        percentages={{
          // Same precedence as the engine: per-case override -> firm setting -> default.
          realisable: inputs?.realisable_pct?.toNumber() ?? c.firm.settings?.realisablePct.toNumber() ?? 85,
          distress: inputs?.distress_pct?.toNumber() ?? c.firm.settings?.distressPct.toNumber() ?? 75,
        }}
        siteContext={{
          area_sqmt: c.area_sqmt,
          gf_plinth_sqmt: siteVisit?.gf_plinth_sqmt ?? null,
          ff_plinth_sqmt: siteVisit?.ff_plinth_sqmt ?? null,
          year_built: siteVisit?.year_built ?? null,
          future_life_yrs: siteVisit?.future_life_yrs ?? null,
        }}
        initialInputs={initialInputs}
        initialResults={initialResults}
      />
    </div>
  )
}
