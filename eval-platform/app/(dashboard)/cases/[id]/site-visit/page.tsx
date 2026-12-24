import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"
import { SiteVisitForm } from "@/components/site-visit/site-visit-form"

export default async function SiteVisitPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: caseId } = await params
  const session = await auth()
  if (!session) return null

  const c = await prisma.case.findUnique({
    where: { id: caseId },
    select: { id: true, case_number: true, firm_id: true, property_address: true, property_nature: true },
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

  const visit = await prisma.siteVisit.findFirst({
    where: { case_id: caseId },
  })

  if (!visit) {
    return (
      <div className="max-w-xl">
        <div className="mb-4">
          <Link href={`/cases/${caseId}`} className="text-sm text-gray-500 hover:text-gray-700">
            ← Back to Case
          </Link>
        </div>
        <div className="rounded-lg border bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-semibold text-gray-900 mb-1">
            {c.case_number}
          </p>
          <p className="text-sm text-gray-500 mb-6">No site visit has been assigned for this case.</p>
          <form action={`/api/cases/${caseId}/site-visit`} method="POST">
            <Link
              href={`/cases/${caseId}`}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors"
            >
              Go to Case to Assign Visit
            </Link>
          </form>
        </div>
      </div>
    )
  }

  // Serialize dates for client component
  const visitData = {
    id: visit.id,
    status: visit.status as string,
    scheduled_date: visit.scheduled_date?.toISOString() ?? null,
    visited_at: visit.visited_at?.toISOString() ?? null,
    gps_lat: visit.gps_lat,
    gps_lng: visit.gps_lng,
    gps_accuracy_m: visit.gps_accuracy_m,
    locality_type: visit.locality_type,
    surrounding_use: visit.surrounding_use,
    flooding_risk: visit.flooding_risk,
    civic_distance_km: visit.civic_distance_km,
    land_level: visit.land_level,
    plot_shape: visit.plot_shape,
    road_available: visit.road_available,
    road_type: visit.road_type,
    road_width_over20ft: visit.road_width_over20ft,
    is_landlocked: visit.is_landlocked,
    water_available: visit.water_available,
    sewerage_available: visit.sewerage_available,
    power_available: visit.power_available,
    is_corner_plot: visit.is_corner_plot,
    occupancy_status: visit.occupancy_status,
    boundary_north: visit.boundary_north,
    boundary_south: visit.boundary_south,
    boundary_east: visit.boundary_east,
    boundary_west: visit.boundary_west,
    dim_north_m: visit.dim_north_m,
    dim_south_m: visit.dim_south_m,
    dim_east_m: visit.dim_east_m,
    dim_west_m: visit.dim_west_m,
    dimensions_match: visit.dimensions_match,
    building_type: visit.building_type,
    construction_type: visit.construction_type,
    year_built: visit.year_built,
    floors_count: visit.floors_count,
    gf_height_m: visit.gf_height_m,
    ff_height_m: visit.ff_height_m,
    gf_plinth_sqmt: visit.gf_plinth_sqmt,
    ff_plinth_sqmt: visit.ff_plinth_sqmt,
    condition_exterior: visit.condition_exterior,
    condition_interior: visit.condition_interior,
    future_life_yrs: visit.future_life_yrs,
    wiring_type: visit.wiring_type,
    fittings_class: visit.fittings_class,
    wc_count: visit.wc_count,
    washbasin_count: visit.washbasin_count,
    water_pump: visit.water_pump,
    faces_main_road: visit.faces_main_road,
    faces_colony_road: visit.faces_colony_road,
    park_adjacent: visit.park_adjacent,
    air_conditioning: visit.air_conditioning,
    air_conditioning_note: visit.air_conditioning_note,
    fire_fighting: visit.fire_fighting,
    fire_fighting_note: visit.fire_fighting_note,
    rain_water_harvesting: visit.rain_water_harvesting,
    rain_water_note: visit.rain_water_note,
    field_notes: visit.field_notes,
  }

  return (
    <div>
      <p className="text-xs text-gray-400 font-mono mb-4">{c.case_number} · {c.property_address}</p>
      <SiteVisitForm visit={visitData} caseId={caseId} propertyNature={c.property_nature} />
    </div>
  )
}
