import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { generateDocxReport } from "@/lib/reports/generate-docx"
import { putObject, getPresignedViewUrl } from "@/lib/storage/s3"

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

  const reports = await prisma.report.findMany({
    where: { case_id: caseId },
    orderBy: { version: "desc" },
  })

  const withUrls = await Promise.all(
    reports.map(async (rep) => ({
      ...rep,
      download_url: rep.file_url ? await getPresignedViewUrl(rep.file_url) : null,
    }))
  )

  return NextResponse.json({ reports: withUrls })
}

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: caseId } = await params
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { firm_id: true } })
  if (!c || c.firm_id !== session.user.firm_id)
    return NextResponse.json({ error: "Not found" }, { status: 404 })

  let buffer: Buffer
  try {
    buffer = await generateDocxReport(caseId)
  } catch (err) {
    console.error("[report/POST]", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Report generation failed." }, { status: 400 })
  }

  const version = (await prisma.report.count({ where: { case_id: caseId } })) + 1
  const s3Key = `reports/${c.firm_id}/${caseId}/report-v${version}.docx`

  await putObject(
    s3Key,
    buffer,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  )

  const report = await prisma.report.create({
    data: {
      case_id: caseId,
      version,
      template_used: "firm-v1",
      file_url: s3Key,
      status: "draft",
      generated_at: new Date(),
      generated_by: (session.user as { id?: string; firm_id: string }).id ?? null,
    },
  })

  const downloadUrl = await getPresignedViewUrl(s3Key)
  return NextResponse.json({ reportId: report.id, downloadUrl, version })
}
