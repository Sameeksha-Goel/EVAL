import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"

// Keyed by ownership_situation (was case_type). small_house/old_house folded
// into present_owner; the 3000 default covers anything unset.
const BASE_AMOUNTS: Record<string, number> = {
  third_party_purchase: 5000,
  present_owner: 4000,
}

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

  const invoice = await prisma.invoice.findFirst({ where: { case_id: caseId } })
  return NextResponse.json({ invoice })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: caseId } = await params
  const c = await prisma.case.findUnique({
    where: { id: caseId },
    select: { firm_id: true, ownership_situation: true },
  })
  if (!c || c.firm_id !== session.user.firm_id)
    return NextResponse.json({ error: "Not found" }, { status: 404 })

  // idempotent — return existing invoice if already created
  const existing = await prisma.invoice.findFirst({ where: { case_id: caseId } })
  if (existing) return NextResponse.json({ invoice: existing })

  const body = await req.json().catch(() => ({})) as { amount?: number }

  const firmId = c.firm_id
  const year = new Date().getFullYear()
  const count = await prisma.invoice.count({ where: { firm_id: firmId } })
  const invoiceNumber = `GCE-INV-${year}-${String(count + 1).padStart(3, "0")}`

  const amount = body.amount ?? BASE_AMOUNTS[c.ownership_situation ?? ""] ?? 3000
  const gst_amount = Math.round(amount * 0.18)
  const total_amount = amount + gst_amount

  const invoice = await prisma.invoice.create({
    data: {
      case_id: caseId,
      firm_id: firmId,
      invoice_number: invoiceNumber,
      amount,
      gst_amount,
      total_amount,
      status: "draft",
    },
  })

  return NextResponse.json({ invoice }, { status: 201 })
}
