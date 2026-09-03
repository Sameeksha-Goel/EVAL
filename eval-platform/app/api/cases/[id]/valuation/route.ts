import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { runValuation, toFlatResults } from "@/lib/valuation/adapter"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: caseId } = await params
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { firm_id: true } })
  if (!c || c.firm_id !== session.user.firm_id)
    return NextResponse.json({ error: "Not found" }, { status: 404 })

  const [inputs, dbResults] = await Promise.all([
    prisma.valuationInput.findFirst({ where: { case_id: caseId }, orderBy: { created_at: "desc" } }),
    prisma.valuationResult.findFirst({ where: { case_id: caseId }, orderBy: { calculated_at: "desc" } }),
  ])

  const results = dbResults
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
        age: null,
        gf_replacement: null,
        gf_depreciation: null,
        ff_replacement: null,
        ff_depreciation: null,
        extra_items_total: null,
        amenities_total: null,
        miscellaneous_total: null,
      }
    : null

  return NextResponse.json({ inputs, results })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: caseId } = await params
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { firm_id: true } })
  if (!c || c.firm_id !== session.user.firm_id)
    return NextResponse.json({ error: "Not found" }, { status: 404 })

  const body = await req.json()

  const inputData = {
    case_id: caseId,
    land_circle_rate: body.land_circle_rate ?? null,
    circle_rate_ref: body.circle_rate_ref ?? null,
    construction_circle_rate: body.construction_circle_rate ?? null,
    construction_class: body.construction_class ?? null,
    adopted_land_rate: body.adopted_land_rate ?? null,
    market_rate_basis: body.market_rate_basis ?? null,
    comparable_ref: body.comparable_ref ?? null,
    gf_construction_rate: body.gf_construction_rate ?? null,
    ff_construction_rate: body.ff_construction_rate ?? null,
    boundary_wall_value: body.boundary_wall_value ?? null,
    boundary_wall_desc: body.boundary_wall_desc ?? null,
    depreciation_override: body.depreciation_override ?? null,
    comparable_found: body.comparable_found ?? null,
    extra_items: body.extra_items ?? [],
    amenities: body.amenities ?? [],
    miscellaneous: body.miscellaneous ?? [],
    valuer_notes: body.valuer_notes ?? null,
  }

  const existing = await prisma.valuationInput.findFirst({ where: { case_id: caseId } })
  if (existing) {
    await prisma.valuationInput.update({ where: { id: existing.id }, data: inputData })
  } else {
    await prisma.valuationInput.create({ data: inputData })
  }

  const result = await runValuation(caseId)
  return NextResponse.json({ results: toFlatResults(result) })
}
