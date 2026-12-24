import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { Prisma } from "@prisma/client"
import { runValuation, toFlatResults } from "@/lib/valuation/adapter"
import { FIRM_ACRE_SQMT } from "@/lib/valuation/acre"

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
    circle_rate_locality: text(body.circle_rate_locality),
    tin_shed_circle_rate: body.tin_shed_circle_rate ?? null,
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

  // Net plot area and per-floor rows are what the engine actually reads
  // (Case.netPlotAreaSqmt + BuildingFloor). Validate before writing anything.
  const num = (v: unknown) => (v == null || v === "" ? null : Number(v))
  const mapArea = num(body.map_plot_area_sqmt)
  const roadWidening = num(body.road_widening_sqmt) ?? 0
  if (mapArea !== null && (!Number.isFinite(mapArea) || mapArea <= 0))
    return NextResponse.json({ error: "Plot area as per map must be a positive number." }, { status: 400 })
  if (!Number.isFinite(roadWidening) || roadWidening < 0 || (mapArea !== null && roadWidening >= mapArea))
    return NextResponse.json({ error: "Road widening must be zero or more, and less than the map plot area." }, { status: 400 })
  // With a map area, net is derived (exact decimal) so the report's "map - road widening = net" adds up.
  const netArea =
    mapArea !== null
      ? new Prisma.Decimal(mapArea).minus(roadWidening).toNumber()
      : num(body.net_plot_area_sqmt)
  if (netArea !== null && (!Number.isFinite(netArea) || netArea < 0))
    return NextResponse.json({ error: "Net plot area must be a positive number." }, { status: 400 })
  const parcelsIn: unknown[] | null = Array.isArray(body.parcels) ? body.parcels : null
  const parcels = (parcelsIn ?? []).map((p, i) => {
    const r = (p ?? {}) as Record<string, unknown>
    const acres = new Prisma.Decimal(Number(r.acres) || 0)
    return {
      caseId,
      sortOrder: i,
      deedNo: text(r.deedNo),
      ownerNames: text(r.owner) ? [text(r.owner)!] : [],
      khasraNo: text(r.khasraNo),
      areaValue: acres,
      areaUnit: "acre" as const,
      areaSqmt: acres.times(FIRM_ACRE_SQMT),
    }
  })
  if (parcels.some((p) => p.areaValue.lte(0)))
    return NextResponse.json({ error: "Each land parcel needs an area in acres greater than 0." }, { status: 400 })

  const dateValuation = body.date_valuation ? new Date(String(body.date_valuation)) : null
  if (dateValuation && Number.isNaN(dateValuation.getTime()))
    return NextResponse.json({ error: "Valuation date is not a valid date." }, { status: 400 })

  const floorsIn: unknown[] | null = Array.isArray(body.floors) ? body.floors : null
  const floors = (floorsIn ?? []).map((f, i) => {
    const r = (f ?? {}) as Record<string, unknown>
    return {
      caseId,
      sortOrder: i,
      floorLabel: String(r.floorLabel ?? "").trim(),
      plinthAreaSqmt: Number(r.plinthAreaSqmt),
      replacementRate: Number(r.replacementRate),
      depreciationPct: r.depreciationPct == null || r.depreciationPct === "" ? 0 : Number(r.depreciationPct),
      ageYears: r.ageYears == null || r.ageYears === "" ? null : Math.round(Number(r.ageYears)),
    }
  })
  const badFloor = floors.find(
    (f) =>
      !f.floorLabel ||
      !Number.isFinite(f.plinthAreaSqmt) || f.plinthAreaSqmt <= 0 ||
      !Number.isFinite(f.replacementRate) || f.replacementRate < 0 ||
      !Number.isFinite(f.depreciationPct) || f.depreciationPct < 0 || f.depreciationPct > 100 ||
      (f.ageYears !== null && !Number.isFinite(f.ageYears))
  )
  if (badFloor)
    return NextResponse.json(
      { error: `Floor "${badFloor.floorLabel || "(unnamed)"}": needs a label, plinth area > 0, a rate, and depreciation between 0 and 100.` },
      { status: 400 }
    )

  await prisma.$transaction(async (tx) => {
    const existing = await tx.valuationInput.findFirst({ where: { case_id: caseId } })
    if (existing) {
      await tx.valuationInput.update({ where: { id: existing.id }, data: inputData })
    } else {
      await tx.valuationInput.create({ data: inputData })
    }
    if ("map_plot_area_sqmt" in body) {
      await tx.case.update({
        where: { id: caseId },
        data: {
          netPlotAreaSqmt: netArea,
          mapPlotAreaSqmt: mapArea,
          roadWideningDeductionSqmt: roadWidening,
          approved_map_no: text(body.approved_map_no),
          approved_map_date: text(body.approved_map_date),
          compounded_map_no: text(body.compounded_map_no),
          compounded_map_date: text(body.compounded_map_date),
          map_authority: text(body.map_authority),
          date_valuation: dateValuation,
          owner_mobile: text(body.owner_mobile),
        },
      })
    } else if ("net_plot_area_sqmt" in body) {
      await tx.case.update({ where: { id: caseId }, data: { netPlotAreaSqmt: netArea } })
    }
    // Parcels define the deed total (as per deeds), like at case creation.
    if (parcelsIn) {
      await tx.landParcel.deleteMany({ where: { caseId } })
      if (parcels.length > 0) await tx.landParcel.createMany({ data: parcels })
      await tx.case.update({
        where: { id: caseId },
        data: { totalPlotAreaSqmt: parcels.length ? parcels.reduce((s, p) => s.plus(p.areaSqmt), new Prisma.Decimal(0)) : null },
      })
    }
    // Only replace floors when the client sent the list (older clients omit it).
    if (floorsIn) {
      await tx.buildingFloor.deleteMany({ where: { caseId } })
      if (floors.length > 0) await tx.buildingFloor.createMany({ data: floors })
    }
  })

  const result = await runValuation(caseId)
  return NextResponse.json({ results: toFlatResults(result), detail: toDetailResults(result) })
}

/** Per-floor + rate working for the results panel (Decimals -> numbers). */
function toDetailResults(r: Awaited<ReturnType<typeof runValuation>>) {
  return {
    effective_land_circle_rate: r.circle.effectiveLandRate.toNumber(),
    construction_area: r.circle.constructionArea.toNumber(),
    floors: r.market.floors.map((f) => ({
      floorLabel: f.floorLabel,
      plinthAreaSqmt: f.plinthAreaSqmt.toNumber(),
      replacementRate: f.replacementRate.toNumber(),
      replacement: f.replacement.toNumber(),
      depreciationPct: f.depreciationPct.toNumber(),
      netValue: f.netValue.toNumber(),
      suggestedDepreciationPct: f.suggestedDepreciationPct?.toNumber() ?? null,
    })),
  }
}

function text(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null
}
