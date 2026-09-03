import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { downloadFileBuffer } from "@/lib/storage/s3"

// Streams the *actual* generated .docx (same file as Download) so it can be
// rendered client-side with docx-preview. This guarantees View and Download
// are always byte-for-byte identical — no separate template to keep in sync.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: caseId } = await params
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { firm_id: true } })
  if (!c || c.firm_id !== session.user.firm_id)
    return NextResponse.json({ error: "Not found" }, { status: 404 })

  const reportId = req.nextUrl.searchParams.get("reportId")

  const report = reportId
    ? await prisma.report.findFirst({ where: { id: reportId, case_id: caseId } })
    : await prisma.report.findFirst({ where: { case_id: caseId }, orderBy: { version: "desc" } })

  if (!report || !report.file_url)
    return NextResponse.json({ error: "No report found." }, { status: 404 })

  try {
    const buffer = await downloadFileBuffer(report.file_url)
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Cache-Control": "no-store",
      },
    })
  } catch {
    return NextResponse.json({ error: "Failed to load report file." }, { status: 500 })
  }
}
