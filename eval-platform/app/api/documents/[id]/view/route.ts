import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { getPresignedViewUrl } from "@/lib/storage/s3"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const doc = await prisma.document.findUnique({
    where: { id },
    select: { firm_id: true, file_url: true, mime_type: true, file_name: true },
  })

  if (!doc || doc.firm_id !== session.user.firm_id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const url = await getPresignedViewUrl(doc.file_url)
  return NextResponse.json({ url, mimeType: doc.mime_type, fileName: doc.file_name })
}
