import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { getPresignedUploadUrl, getPresignedViewUrl } from "@/lib/storage/s3"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: visitId } = await params

  const visit = await prisma.siteVisit.findFirst({
    where: { id: visitId, case: { firm_id: session.user.firm_id } },
    select: { id: true, case_id: true },
  })
  if (!visit) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const body = await req.json()
  const { fileName, fileSize, mimeType, category, caption } = body

  const timestamp = Date.now()
  const safeName = (fileName as string).replace(/[^a-zA-Z0-9._-]/g, "_")
  const s3Key = `site-photos/${session.user.firm_id}/${visitId}/${timestamp}-${safeName}`

  const uploadUrl = await getPresignedUploadUrl(s3Key, mimeType)

  const existingCount = await prisma.sitePhoto.count({ where: { site_visit_id: visitId } })

  const photo = await prisma.sitePhoto.create({
    data: {
      site_visit_id: visitId,
      case_id: visit.case_id,
      file_url: s3Key,
      file_size_bytes: fileSize ?? null,
      category: category ?? null,
      caption: caption ?? null,
      photo_order: existingCount + 1,
      uploaded_by: session.user.id,
    },
  })

  return NextResponse.json({ photoId: photo.id, uploadUrl, s3Key }, { status: 201 })
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: visitId } = await params

  const visit = await prisma.siteVisit.findFirst({
    where: { id: visitId, case: { firm_id: session.user.firm_id } },
    select: { id: true },
  })
  if (!visit) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const photos = await prisma.sitePhoto.findMany({
    where: { site_visit_id: visitId },
    orderBy: { photo_order: "asc" },
  })

  const photosWithUrls = await Promise.all(
    photos.map(async (p) => ({
      ...p,
      view_url: await getPresignedViewUrl(p.file_url),
    }))
  )

  return NextResponse.json(photosWithUrls)
}
