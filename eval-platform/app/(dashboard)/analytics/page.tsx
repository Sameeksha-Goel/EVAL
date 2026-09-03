import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"

const PROPERTY_NATURE_LABELS: Record<string, string> = {
  residential: "Residential",
  commercial: "Commercial",
  industrial: "Industrial",
  agricultural: "Agricultural",
}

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

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" })
}

export default async function AnalyticsPage() {
  const session = await auth()
  if (!session) return null

  const firmId = session.user.firm_id
  const now = new Date()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1)

  const [
    allCases,
    trendCases,
    completedWithDates,
    byType,
    byStatus,
  ] = await Promise.all([
    // this month summary
    prisma.case.findMany({
      where: { firm_id: firmId, created_at: { gte: startOfMonth } },
      select: { status: true },
    }),
    // 6-month trend
    prisma.case.findMany({
      where: { firm_id: firmId, created_at: { gte: sixMonthsAgo } },
      select: { created_at: true, status: true },
    }),
    // for avg days
    prisma.case.findMany({
      where: {
        firm_id: firmId,
        status: { in: ["completed", "invoiced"] },
        date_submitted: { not: null },
      },
      select: { created_at: true, date_submitted: true },
    }),
    // by type
    prisma.case.groupBy({
      by: ["property_nature"],
      where: { firm_id: firmId },
      _count: { _all: true },
      orderBy: { _count: { property_nature: "desc" } },
    }),
    // by status
    prisma.case.groupBy({
      by: ["status"],
      where: { firm_id: firmId },
      _count: { _all: true },
      orderBy: { _count: { status: "desc" } },
    }),
  ])

  // This month
  const receivedThisMonth = allCases.length
  const completedThisMonth = allCases.filter(
    (c) => c.status === "completed" || c.status === "invoiced"
  ).length

  // Average days to complete
  let avgDays = 0
  if (completedWithDates.length > 0) {
    const totalDays = completedWithDates.reduce((sum, c) => {
      const diff =
        new Date(c.date_submitted!).getTime() - new Date(c.created_at).getTime()
      return sum + diff / (1000 * 60 * 60 * 24)
    }, 0)
    avgDays = Math.round(totalDays / completedWithDates.length)
  }

  // 6-month trend
  const monthKeys: string[] = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    monthKeys.push(monthKey(d))
  }

  const trendMap = new Map<string, { received: number; completed: number }>(
    monthKeys.map((k) => [k, { received: 0, completed: 0 }])
  )

  for (const c of trendCases) {
    const k = monthKey(new Date(c.created_at))
    if (trendMap.has(k)) {
      trendMap.get(k)!.received++
      if (c.status === "completed" || c.status === "invoiced") {
        trendMap.get(k)!.completed++
      }
    }
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {now.toLocaleDateString("en-IN", { month: "long", year: "numeric" })} overview
        </p>
      </div>

      {/* This month summary */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: "Cases Received", value: receivedThisMonth },
          { label: "Cases Completed", value: completedThisMonth },
          { label: "Avg. Days to Complete", value: avgDays > 0 ? `${avgDays}d` : "—" },
        ].map((s) => (
          <div key={s.label} className="rounded-lg border bg-white p-5 shadow-sm">
            <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{s.label}</p>
            <p className="mt-1 text-3xl font-bold text-gray-900">{s.value}</p>
            <p className="text-xs text-gray-400 mt-1">this month</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        {/* Cases by type */}
        <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b bg-gray-50">
            <h2 className="text-sm font-semibold text-gray-900">Cases by Property Nature</h2>
          </div>
          <table className="w-full text-sm">
            <tbody className="divide-y">
              {byType.map((row) => (
                <tr key={row.property_nature ?? "unknown"} className="hover:bg-gray-50">
                  <td className="px-5 py-3 text-gray-700">
                    {row.property_nature ? PROPERTY_NATURE_LABELS[row.property_nature] ?? row.property_nature : "—"}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-gray-900">
                    {row._count._all}
                  </td>
                </tr>
              ))}
              {byType.length === 0 && (
                <tr>
                  <td colSpan={2} className="px-5 py-6 text-center text-xs text-gray-400">
                    No data yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Cases by status */}
        <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b bg-gray-50">
            <h2 className="text-sm font-semibold text-gray-900">Cases by Status</h2>
          </div>
          <table className="w-full text-sm">
            <tbody className="divide-y">
              {byStatus.map((row) => (
                <tr key={row.status} className="hover:bg-gray-50">
                  <td className="px-5 py-3 text-gray-700">
                    {STATUS_LABELS[row.status] ?? row.status}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-gray-900">
                    {row._count._all}
                  </td>
                </tr>
              ))}
              {byStatus.length === 0 && (
                <tr>
                  <td colSpan={2} className="px-5 py-6 text-center text-xs text-gray-400">
                    No data yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly trend */}
      <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b bg-gray-50">
          <h2 className="text-sm font-semibold text-gray-900">Monthly Trend — Last 6 Months</h2>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-5 py-2.5 font-medium text-gray-600">Month</th>
              <th className="text-right px-5 py-2.5 font-medium text-gray-600">Received</th>
              <th className="text-right px-5 py-2.5 font-medium text-gray-600">Completed</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {monthKeys.map((k) => {
              const d = trendMap.get(k)!
              return (
                <tr key={k} className="hover:bg-gray-50">
                  <td className="px-5 py-3 text-gray-700">{monthLabel(k)}</td>
                  <td className="px-5 py-3 text-right font-semibold text-gray-900">
                    {d.received}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-gray-900">
                    {d.completed}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
