import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"
import { InvoiceView } from "@/components/invoice/invoice-view"

export default async function InvoicePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: caseId } = await params
  const session = await auth()
  if (!session) return null

  const c = await prisma.case.findUnique({
    where: { id: caseId },
    include: {
      firm: {
        select: {
          name: true,
          address: true,
          city: true,
          phone: true,
          email: true,
          valuer_name: true,
          gstin: true,
        },
      },
    },
  })

  if (!c || c.firm_id !== session.user.firm_id) {
    return (
      <div className="text-center py-24">
        <p className="text-gray-500 text-sm">Case not found.</p>
        <Link href="/cases" className="mt-4 inline-block text-sm text-blue-600 hover:underline">
          ← Back to Cases
        </Link>
      </div>
    )
  }

  const invoice = await prisma.invoice.findFirst({ where: { case_id: caseId } })

  const invoiceData = invoice
    ? {
        id: invoice.id,
        invoice_number: invoice.invoice_number,
        amount: invoice.amount,
        gst_amount: invoice.gst_amount,
        total_amount: invoice.total_amount,
        status: invoice.status as string,
        issued_at: invoice.issued_at?.toISOString() ?? null,
        paid_at: invoice.paid_at?.toISOString() ?? null,
        payment_method: invoice.payment_method,
      }
    : null

  return (
    <div>
      <div className="flex items-center gap-3 text-sm text-gray-500 mb-6">
        <Link href={`/cases/${caseId}`} className="hover:text-gray-700">
          ← Back to Case
        </Link>
        <span>·</span>
        <span className="font-mono text-gray-400">{c.case_number}</span>
      </div>

      <div className="mb-4">
        <h1 className="text-xl font-bold text-gray-900">Invoice</h1>
      </div>

      <InvoiceView
        caseContext={{
          id: c.id,
          case_number: c.case_number,
          property_address: c.property_address,
          owner_names: c.owner_names,
          bank_name: c.bank_name,
          bank_branch: c.bank_branch,
          bank_ref_number: c.bank_ref_number,
          ownership_situation: c.ownership_situation,
          firm: c.firm,
        }}
        initialInvoice={invoiceData}
      />
    </div>
  )
}
