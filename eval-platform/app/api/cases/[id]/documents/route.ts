import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { getPresignedUploadUrl } from "@/lib/storage/s3"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: caseId } = await params

  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { firm_id: true } })
  if (!c || c.firm_id !== session.user.firm_id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const documents = await prisma.document.findMany({
    where: { case_id: caseId },
    orderBy: { uploaded_at: "desc" },
  })

  return NextResponse.json(documents)
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: caseId } = await params

  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { firm_id: true } })
  if (!c || c.firm_id !== session.user.firm_id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: { fileName: string; fileSize: number; mimeType: string; documentType: string }
  try {
    body = await req.json()
  } catch (e) {
    console.error("[documents/POST] failed to parse body:", e)
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
  }

  const { fileName, fileSize, mimeType, documentType } = body
  console.log("[documents/POST] body:", { fileName, fileSize, mimeType, documentType })

  const timestamp = Date.now()
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_")
  const s3Key = `documents/${session.user.firm_id}/${caseId}/${timestamp}-${safeName}`
  console.log("[documents/POST] s3Key:", s3Key)

  let uploadUrl: string
  try {
    uploadUrl = await getPresignedUploadUrl(s3Key, mimeType)
    console.log("[documents/POST] presigned URL generated OK")
  } catch (e) {
    console.error("[documents/POST] getPresignedUploadUrl failed:", e)
    const msg = e instanceof Error ? e.message : String(e)
    return NextResponse.json({ error: `S3 presign failed: ${msg}` }, { status: 500 })
  }

  const document = await prisma.document.create({
    data: {
      case_id: caseId,
      firm_id: session.user.firm_id,
      document_type: documentType as import("@prisma/client").DocumentType,
      file_name: fileName,
      file_url: s3Key,
      file_size_bytes: fileSize ?? null,
      mime_type: mimeType ?? null,
      ocr_status: "pending",
      uploaded_by: session.user.id,
    },
  })

  return NextResponse.json({ documentId: document.id, uploadUrl, s3Key }, { status: 201 })
}
