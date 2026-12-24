import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"

async function getVisitForSession(id: string, firmId: string) {
  return prisma.siteVisit.findFirst({
    where: { id, case: { firm_id: firmId } },
  })
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const visit = await prisma.siteVisit.findFirst({
    where: { id, case: { firm_id: session.user.firm_id } },
    include: { photos: { orderBy: { photo_order: "asc" } }, assignee: { select: { name: true } } },
  })

  if (!visit) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json(visit)
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const visit = await getVisitForSession(id, session.user.firm_id)
  if (!visit) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const body = await req.json()

  // If marking complete, set completed_at
  if (body.status === "completed" && visit.status !== "completed") {
    body.completed_at = new Date()
  }

  // Parse numeric and boolean fields from strings
  const data = parseVisitBody(body)

  const updated = await prisma.siteVisit.update({ where: { id }, data })
  return NextResponse.json(updated)
}

function parseVisitBody(body: Record<string, unknown>) {
  const floatFields = [
    "gps_lat", "gps_lng", "gps_accuracy_m", "civic_distance_km",
    "dim_north_m", "dim_south_m", "dim_east_m", "dim_west_m",
    "gf_height_m", "ff_height_m", "gf_plinth_sqmt", "ff_plinth_sqmt",
  ]
  const intFields = ["year_built", "floors_count", "future_life_yrs", "wc_count", "washbasin_count"]
  const boolFields = [
    "flooding_risk", "road_available", "road_width_over20ft", "is_landlocked",
    "water_available", "sewerage_available", "power_available", "is_corner_plot",
    "dimensions_match", "water_pump", "faces_main_road", "faces_colony_road", "park_adjacent",
    "air_conditioning", "fire_fighting", "rain_water_harvesting",
  ]
  const dateFields = ["scheduled_date", "visited_at"]

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: Record<string, any> = {}

  for (const [k, v] of Object.entries(body)) {
    if (v === null || v === undefined || v === "") {
      out[k] = null
    } else if (floatFields.includes(k)) {
      const n = parseFloat(String(v))
      out[k] = isNaN(n) ? null : n
    } else if (intFields.includes(k)) {
      const n = parseInt(String(v), 10)
      out[k] = isNaN(n) ? null : n
    } else if (boolFields.includes(k)) {
      out[k] = v === true || v === "true"
    } else if (dateFields.includes(k)) {
      out[k] = v ? new Date(v as string) : null
    } else {
      out[k] = v
    }
  }

  return out
}
