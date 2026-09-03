import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"
import { ValuationForm } from "@/components/valuation/valuation-form"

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

  const [siteVisit, inputs, dbResults] = await Promise.all([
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
  ])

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
        adopted_land_rate: inputs.adopted_land_rate,
        market_rate_basis: inputs.market_rate_basis,
        construction_circle_rate: inputs.construction_circle_rate,
        construction_class: inputs.construction_class,
        gf_construction_rate: inputs.gf_construction_rate,
        ff_construction_rate: inputs.ff_construction_rate,
        boundary_wall_value: inputs.boundary_wall_value,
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
