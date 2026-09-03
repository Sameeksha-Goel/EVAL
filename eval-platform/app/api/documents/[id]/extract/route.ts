import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { extractDocumentFields } from "@/lib/ai/extract"

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: documentId } = await params

  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: { case: { select: { firm_id: true } } },
  })
  if (!doc || doc.case.firm_id !== session.user.firm_id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  await prisma.document.update({
    where: { id: documentId },
    data: { ocr_status: "processing", ocr_started_at: new Date() },
  })

  // Fire and forget — extraction runs async, client polls for status
  extractDocumentFields(documentId).catch((err) => {
    console.error("[extract/POST] fire-and-forget error:", err)
  })

  return NextResponse.json({ message: "Extraction started" })
}
