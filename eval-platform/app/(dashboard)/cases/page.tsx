import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"

const STATUS_LABELS: Record<string, string> = {
  received: "Received",
  documents_pending: "Docs Pending",
  extraction_in_progress: "Extraction",
  extraction_review: "Ext. Review",
  site_visit_pending: "Site Visit",
  site_visit_done: "Visit Done",
  drafting: "Drafting",
  valuer_review: "Valuer Review",
  submitted: "Submitted",
  revision_requested: "Revision",
  completed: "Completed",
  invoiced: "Invoiced",
}

const STATUS_COLORS: Record<string, string> = {
  received: "bg-blue-100 text-blue-700",
  documents_pending: "bg-yellow-100 text-yellow-700",
  extraction_in_progress: "bg-orange-100 text-orange-700",
  extraction_review: "bg-orange-100 text-orange-700",
  site_visit_pending: "bg-purple-100 text-purple-700",
  site_visit_done: "bg-indigo-100 text-indigo-700",
  drafting: "bg-cyan-100 text-cyan-700",
  valuer_review: "bg-amber-100 text-amber-700",
  submitted: "bg-teal-100 text-teal-700",
  revision_requested: "bg-red-100 text-red-700",
  completed: "bg-green-100 text-green-700",
  invoiced: "bg-emerald-100 text-emerald-700",
}

const OWNERSHIP_LABELS: Record<string, string> = {
  present_owner: "Present Owner",
  third_party_purchase: "Third Party Purchase",
}

const NATURE_LABELS: Record<string, string> = {
  residential: "Residential",
  commercial: "Commercial",
  industrial: "Industrial",
  agricultural: "Agricultural",
}

export default async function CasesPage() {
  const session = await auth()
  if (!session) return null

  const cases = await prisma.case.findMany({
    where: { firm_id: session.user.firm_id },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      case_number: true,
      property_address: true,
      bank_name: true,
      ownership_situation: true,
      property_nature: true,
      status: true,
      date_received: true,
      _count: { select: { documents: true } },
    },
  })

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Cases</h1>
          <p className="text-sm text-muted-foreground mt-1">{cases.length} total</p>
        </div>
        <Link
          href="/cases/new"
          className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors"
        >
          + New Case
        </Link>
      </div>

      {cases.length === 0 ? (
        <div className="rounded-lg border bg-white p-16 text-center shadow-sm">
          <p className="text-gray-500 text-sm">No cases yet. Create your first case.</p>
          <Link
            href="/cases/new"
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors"
          >
            + New Case
          </Link>
        </div>
      ) : (
        <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Case No.</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Property Address</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Bank</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Type</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Date Received</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {cases.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <Link
                      href={`/cases/${c.id}`}
                      className="font-mono font-medium text-blue-600 hover:underline"
                    >
                      {c.case_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-700 max-w-xs truncate">
                    {c.property_address ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{c.bank_name ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-700">
                    <div>{c.ownership_situation ? OWNERSHIP_LABELS[c.ownership_situation] ?? c.ownership_situation : "—"}</div>
                    <div className="text-xs text-gray-500">{c.property_nature ? NATURE_LABELS[c.property_nature] ?? c.property_nature : "—"}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        STATUS_COLORS[c.status] ?? "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {STATUS_LABELS[c.status] ?? c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {c.date_received
                      ? new Date(c.date_received).toLocaleDateString("en-IN")
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {c._count.documents > 0 && (
                      <Link
                        href={`/cases/${c.id}/review`}
                        className="text-xs text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        Review
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
