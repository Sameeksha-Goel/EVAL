import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"

const STATUS_LABELS: Record<string, string> = {
  received: "Received",
  documents_pending: "Documents Pending",
  extraction_in_progress: "Extraction In Progress",
  extraction_review: "Extraction Review",
  site_visit_pending: "Site Visit Pending",
  site_visit_done: "Site Visit Done",
  drafting: "Drafting",
  valuer_review: "Valuer Review",
  submitted: "Submitted",
  revision_requested: "Revision Requested",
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

const PIPELINE_STAGES = [
  { label: "Received",   statuses: ["received", "documents_pending"] },
  { label: "Extraction", statuses: ["extraction_in_progress", "extraction_review"] },
  { label: "Site Visit", statuses: ["site_visit_pending", "site_visit_done"] },
  { label: "Drafting",   statuses: ["drafting"] },
  { label: "Review",     statuses: ["valuer_review", "revision_requested"] },
  { label: "Submitted",  statuses: ["submitted"] },
  { label: "Completed",  statuses: ["completed", "invoiced"] },
]

function fmtINR(n: number | null | undefined): string {
  if (!n) return "Rs. 0"
  const str = Math.round(n).toString()
  const len = str.length
  if (len <= 3) return "Rs. " + str
  let result = str.substring(len - 3)
  let rem = str.substring(0, len - 3)
  while (rem.length > 2) {
    result = rem.substring(rem.length - 2) + "," + result
    rem = rem.substring(0, rem.length - 2)
  }
  if (rem) result = rem + "," + result
  return "Rs. " + result
}

export default async function DashboardPage() {
  const session = await auth()
  if (!session) return null

  const firmId = session.user.firm_id
  const now = new Date()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const [
    activeCases,
    pendingSiteVisits,
    reportsThisMonth,
    revenueAgg,
    pipelineRaw,
    recentCases,
  ] = await Promise.all([
    prisma.case.count({
      where: { firm_id: firmId, status: { notIn: ["completed", "invoiced"] } },
    }),
    prisma.siteVisit.count({
      where: { case: { firm_id: firmId }, status: "pending" },
    }),
    prisma.report.count({
      where: {
        case: { firm_id: firmId },
        generated_at: { gte: startOfMonth },
      },
    }),
    prisma.invoice.aggregate({
      where: {
        firm_id: firmId,
        status: "paid",
        paid_at: { gte: startOfMonth },
      },
      _sum: { total_amount: true },
    }),
    prisma.case.groupBy({
      by: ["status"],
      where: { firm_id: firmId },
      _count: { _all: true },
    }),
    prisma.case.findMany({
      where: { firm_id: firmId },
      orderBy: { updated_at: "desc" },
      take: 5,
      select: {
        id: true,
        case_number: true,
        property_address: true,
        status: true,
        updated_at: true,
      },
    }),
  ])

  const revenue = revenueAgg._sum.total_amount

  const statusMap = new Map<string, number>(pipelineRaw.map((p) => [p.status as string, p._count._all]))
  const pipelineCounts = PIPELINE_STAGES.map((stage) => ({
    label: stage.label,
    count: stage.statuses.reduce((sum, s) => sum + (statusMap.get(s) ?? 0), 0),
  }))

  const stats = [
    { label: "Active Cases", value: String(activeCases), sub: "not yet completed" },
    { label: "Pending Site Visits", value: String(pendingSiteVisits), sub: "awaiting field inspection" },
    { label: "Reports This Month", value: String(reportsThisMonth), sub: "generated in " + now.toLocaleDateString("en-IN", { month: "long" }) },
    { label: "Revenue This Month", value: fmtINR(revenue), sub: "paid invoices" },
  ]

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Welcome back, {session.user.name}
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-lg border bg-white p-5 shadow-sm">
            <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{stat.label}</p>
            <p className="mt-1 text-3xl font-bold text-gray-900">{stat.value}</p>
            <p className="text-xs text-gray-400 mt-1">{stat.sub}</p>
          </div>
        ))}
      </div>

      {/* Case Pipeline */}
      <div className="rounded-lg border bg-white p-5 shadow-sm mb-6">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Case Pipeline</h2>
        <div className="flex items-center gap-0 overflow-x-auto pb-2">
          {pipelineCounts.map((stage, i) => (
            <div key={stage.label} className="flex items-center shrink-0">
              <div
                className={`flex flex-col items-center px-4 py-3 rounded-lg min-w-[88px] ${
                  stage.count > 0 ? "bg-gray-900 text-white" : "bg-gray-50 text-gray-400 border border-gray-200"
                }`}
              >
                <span className={`text-2xl font-bold ${stage.count > 0 ? "text-white" : "text-gray-300"}`}>
                  {stage.count}
                </span>
                <span className={`text-xs mt-1 text-center leading-tight ${stage.count > 0 ? "text-gray-300" : "text-gray-400"}`}>
                  {stage.label}
                </span>
              </div>
              {i < pipelineCounts.length - 1 && (
                <span className="text-gray-300 mx-1 text-lg select-none">›</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Cases */}
      <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">Recent Cases</h2>
          <Link href="/cases" className="text-xs text-blue-600 hover:underline">
            View all →
          </Link>
        </div>
        {recentCases.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-gray-400">No cases yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-5 py-2.5 font-medium text-gray-600">Case No.</th>
                <th className="text-left px-5 py-2.5 font-medium text-gray-600">Property</th>
                <th className="text-left px-5 py-2.5 font-medium text-gray-600">Status</th>
                <th className="text-left px-5 py-2.5 font-medium text-gray-600">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {recentCases.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3">
                    <Link
                      href={`/cases/${c.id}`}
                      className="font-mono font-medium text-blue-600 hover:underline text-xs"
                    >
                      {c.case_number}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-gray-700 text-xs max-w-[220px] truncate">
                    {c.property_address ?? "—"}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        STATUS_COLORS[c.status] ?? "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {STATUS_LABELS[c.status] ?? c.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-gray-500">
                    {new Date(c.updated_at).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
