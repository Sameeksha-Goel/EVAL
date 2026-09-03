import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { deleteFile } from "@/lib/storage/s3"

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const doc = await prisma.document.findUnique({ where: { id }, select: { firm_id: true } })
  if (!doc || doc.firm_id !== session.user.firm_id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const body = await req.json()

  const updated = await prisma.document.update({
    where: { id },
    data: {
      ocr_status: body.ocr_status,
      is_low_quality: body.is_low_quality,
      is_handwritten: body.is_handwritten,
      page_count: body.page_count,
      ocr_started_at: body.ocr_started_at,
      ocr_completed_at: body.ocr_completed_at,
      ocr_error: body.ocr_error,
    },
  })

  return NextResponse.json(updated)
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const doc = await prisma.document.findUnique({
    where: { id },
    select: { firm_id: true, file_url: true },
  })
  if (!doc || doc.firm_id !== session.user.firm_id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  await prisma.document.delete({ where: { id } })

  try {
    await deleteFile(doc.file_url)
  } catch {
    // S3 delete failure is non-fatal — DB record is already gone
  }

  return new NextResponse(null, { status: 204 })
}
