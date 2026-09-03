import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { deleteFile } from "@/lib/storage/s3"

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const photo = await prisma.sitePhoto.findFirst({
    where: { id, site_visit: { case: { firm_id: session.user.firm_id } } },
  })
  if (!photo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  await deleteFile(photo.file_url)
  await prisma.sitePhoto.delete({ where: { id } })

  return NextResponse.json({ ok: true })
}
