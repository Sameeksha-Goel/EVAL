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

  const field = await prisma.extractedField.findUnique({
    where: { id },
    include: { case: { select: { firm_id: true } } },
  })
  if (!field || field.case.firm_id !== session.user.firm_id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const body: { verified_value?: string | null; is_verified?: boolean } = await req.json()

  const updated = await prisma.extractedField.update({
    where: { id },
    data: {
      ...(body.verified_value !== undefined && {
        verified_value: body.verified_value,
        was_corrected: body.verified_value !== field.field_value,
      }),
      ...(body.is_verified !== undefined && {
        is_verified: body.is_verified,
        verified_by: body.is_verified ? session.user.id : null,
        verified_at: body.is_verified ? new Date() : null,
      }),
    },
  })

  return NextResponse.json(updated)
}
