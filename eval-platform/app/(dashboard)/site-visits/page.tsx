import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"

export default async function SiteVisitsPage() {
  const session = await auth()
  if (!session) return null

  const visits = await prisma.siteVisit.findMany({
    where: { case: { firm_id: session.user.firm_id } },
    include: {
      case: { select: { id: true, case_number: true, property_address: true } },
      assignee: { select: { name: true } },
    },
    orderBy: { created_at: "desc" },
  })

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Site Visits</h1>
        <p className="text-sm text-muted-foreground mt-1">{visits.length} total</p>
      </div>

      {visits.length === 0 ? (
        <div className="rounded-lg border bg-white p-16 text-center shadow-sm">
          <p className="text-gray-500 text-sm">No site visits yet.</p>
          <p className="text-gray-400 text-xs mt-1">
            Assign a site visit from a case page.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Case No.</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Property Address</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Assigned To</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Scheduled</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visits.map((v) => (
                <tr key={v.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <Link
                      href={`/cases/${v.case.id}`}
                      className="font-mono font-medium text-blue-600 hover:underline"
                    >
                      {v.case.case_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-700 max-w-xs truncate">
                    {v.case.property_address ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {v.assignee?.name ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {v.scheduled_date
                      ? new Date(v.scheduled_date).toLocaleDateString("en-IN")
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        v.status === "completed"
                          ? "bg-green-100 text-green-700"
                          : "bg-yellow-100 text-yellow-700"
                      }`}
                    >
                      {v.status === "completed" ? "Completed" : "Pending"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/cases/${v.case.id}/site-visit`}
                      className="text-xs text-blue-600 hover:text-blue-800 hover:underline"
                    >
                      Open
                    </Link>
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
