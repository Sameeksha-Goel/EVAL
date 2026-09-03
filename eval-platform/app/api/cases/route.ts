import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"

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
      status: "received",
      date_received: body.date_received ? new Date(body.date_received) : null,
    },
  })

  return NextResponse.json(newCase, { status: 201 })
}
