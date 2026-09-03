import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    select: { firm_id: true, status: true, amount: true },
  })
  if (!invoice || invoice.firm_id !== session.user.firm_id)
    return NextResponse.json({ error: "Not found" }, { status: 404 })

  const body = await req.json() as {
    status?: string
    amount?: number
    payment_method?: string
    paid_at?: string
    issued_at?: string
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: Record<string, any> = {}

  if (body.status) data.status = body.status
  if (body.status === "sent" && invoice.status !== "sent") {
    data.issued_at = body.issued_at ? new Date(body.issued_at) : new Date()
  }
  if (body.status === "paid") {
    data.paid_at = body.paid_at ? new Date(body.paid_at) : new Date()
    data.payment_method = body.payment_method ?? null
  }

  if (body.amount != null) {
    const amount = body.amount
    data.amount = amount
    data.gst_amount = Math.round(amount * 0.18)
    data.total_amount = amount + data.gst_amount
  }

  const updated = await prisma.invoice.update({ where: { id }, data })
  return NextResponse.json({ invoice: updated })
}
