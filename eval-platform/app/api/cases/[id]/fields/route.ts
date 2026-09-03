import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"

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

  const fields = await prisma.extractedField.findMany({
    where: { case_id: caseId },
    include: { document: { select: { document_type: true } } },
    orderBy: { created_at: "asc" },
  })

  console.log(`[fields/GET] caseId=${caseId} → ${fields.length} fields found`)

  // Group by document_id, include document_type label from joined document
  const map = new Map<string, { document_id: string; document_type: string; fields: object[] }>()

  for (const { document: doc, ...field } of fields) {
    const key = field.document_id
    if (!map.has(key)) {
      map.set(key, { document_id: key, document_type: doc.document_type, fields: [] })
    }
    map.get(key)!.fields.push(field)
  }

  const result = Array.from(map.values())
  console.log(`[fields/GET] returning ${result.length} groups`)
  return NextResponse.json(result)
}
