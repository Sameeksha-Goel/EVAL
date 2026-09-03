import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { Prisma } from "@prisma/client"
import { toSqmt } from "@/lib/units"

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const cases = await prisma.case.findMany({
    where: { firm_id: session.user.firm_id },
    orderBy: { created_at: "desc" },
  })

  return NextResponse.json(cases)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = await req.json()

  const year = new Date().getFullYear()
  const count = await prisma.case.count({ where: { firm_id: session.user.firm_id } })
  const seq = (count + 1).toString().padStart(3, "0")
  const case_number = `GCE-${year}-${seq}`

  const owner_names = body.owner_names
    ? (body.owner_names as string)
        .split(",")
        .map((s: string) => s.trim())
        .filter(Boolean)
    : []

  // Agricultural cases: repeatable khasra parcels (reuses LandParcel). Net area
  // = SUM(parcel sqmt) - road widening. Non-agri cases keep area_sqmt from extraction.
  const isAgri = body.property_nature === "agricultural"
  const khasraLines: { khasra_no?: string; area_acres?: string | number }[] =
    isAgri && Array.isArray(body.khasra_lines) ? body.khasra_lines : []
  const parcels = khasraLines
    .filter((k) => k.area_acres != null && `${k.area_acres}`.trim() !== "")
    .map((k, i) => ({
      khasraNo: k.khasra_no?.trim() || null,
      areaValue: `${k.area_acres}`,
      areaUnit: "acre" as const,
      areaSqmt: toSqmt(`${k.area_acres}`, "acre").toFixed(4),
      sortOrder: i,
    }))
  let agriData: Record<string, unknown> = {}
  if (parcels.length) {
    const total = parcels.reduce((s, p) => s.plus(p.areaSqmt), new Prisma.Decimal(0))
    const roadWidening = body.road_widening_acres
      ? toSqmt(`${body.road_widening_acres}`, "acre").toFixed(4)
      : "0"
    agriData = {
      landParcels: { create: parcels },
      totalPlotAreaSqmt: total.toFixed(4),
      roadWideningDeductionSqmt: roadWidening,
      netPlotAreaSqmt: total.minus(roadWidening).toFixed(4),
    }
  }

  const newCase = await prisma.case.create({
    data: {
      firm_id: session.user.firm_id,
      case_number,
      purpose_of_valuation: body.purpose_of_valuation || null,
      ownership_situation: body.ownership_situation || null,
      property_nature: body.property_nature || "residential",
      bank_name: body.bank_name || null,
      bank_branch: body.bank_branch || null,
      bank_ref_number: body.bank_ref_number || null,
      purpose_of_val: body.purpose_of_val || null,
      property_address: body.property_address || null,
      plot_number: body.plot_number || null,
      colony_name: body.colony_name || null,
      tehsil: body.tehsil || null,
      district: body.district || null,
      state: body.state || null,
      owner_names,
      ...agriData,
      status: "received",
      date_received: body.date_received ? new Date(body.date_received) : null,
    },
  })

  return NextResponse.json(newCase, { status: 201 })
}
