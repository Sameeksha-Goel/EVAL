import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import { redirect } from "next/navigation"
import { ReviewPanel } from "@/components/review/review-panel"

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const session = await auth()
  if (!session) redirect("/login")

  const c = await prisma.case.findUnique({
    where: { id },
    select: { id: true, case_number: true, firm_id: true },
  })

  if (!c || c.firm_id !== session.user.firm_id) {
    redirect("/cases")
  }

  const documents = await prisma.document.findMany({
    where: { case_id: id },
    select: {
      id: true,
      document_type: true,
      file_name: true,
      mime_type: true,
      ocr_status: true,
    },
    orderBy: { uploaded_at: "desc" },
  })

  return (
    <ReviewPanel
      caseId={c.id}
      caseNumber={c.case_number}
      initialDocuments={documents.map((d) => ({
        id: d.id,
        document_type: d.document_type as string,
        file_name: d.file_name,
        mime_type: d.mime_type,
        ocr_status: d.ocr_status as string,
      }))}
    />
  )
}
