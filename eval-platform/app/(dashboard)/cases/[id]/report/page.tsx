"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"

interface ReportRecord {
  id: string
  version: number
  status: string
  generated_at: string | null
  download_url: string | null
}

function viewHref(caseId: string, reportId?: string) {
  return `/cases/${caseId}/report/view${reportId ? `?reportId=${reportId}` : ""}`
}

export default function ReportPage() {
  const params = useParams()
  const caseId = params.id as string

  const [reports, setReports] = useState<ReportRecord[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [activeUrl, setActiveUrl] = useState<string | null>(null)
  const [activeVersion, setActiveVersion] = useState<number | null>(null)
  const [activeReportId, setActiveReportId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchReports()
  }, [caseId])

  async function fetchReports() {
    setLoadingHistory(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/report`)
      if (res.ok) {
        const data = await res.json() as { reports: ReportRecord[] }
        setReports(data.reports)
        if (data.reports.length > 0 && data.reports[0].download_url) {
          setActiveUrl(data.reports[0].download_url)
          setActiveVersion(data.reports[0].version)
          setActiveReportId(data.reports[0].id)
        }
      }
    } finally {
      setLoadingHistory(false)
    }
  }

  async function handleGenerate() {
    setGenerating(true)
    setError(null)
    try {
      const res = await fetch(`/api/cases/${caseId}/report`, { method: "POST" })
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string }
        setError(data.error ?? "Failed to generate report.")
        return
      }
      const data = await res.json() as { reportId: string; downloadUrl: string; version: number }
      setActiveUrl(data.downloadUrl)
      setActiveVersion(data.version)
      setActiveReportId(data.reportId)
      await fetchReports()
    } catch {
      setError("An unexpected error occurred.")
    } finally {
      setGenerating(false)
    }
  }

  function fmtDate(s: string | null): string {
    if (!s) return "—"
    return new Date(s).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <Link href={`/cases/${caseId}`} className="hover:text-gray-700">
            ← Back to Case
          </Link>
          <span>·</span>
          <Link href={`/cases/${caseId}/valuation`} className="text-blue-600 hover:underline">
            ← Valuation Inputs
          </Link>
        </div>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          {generating ? "Generating…" : reports.length > 0 ? "Regenerate Report" : "Generate Report"}
        </button>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 mb-4">
          {error}
        </div>
      )}

      {generating && (
        <div className="rounded-lg border bg-blue-50 px-5 py-8 text-center mb-4">
          <p className="text-sm font-medium text-blue-800">Generating report…</p>
          <p className="text-xs text-blue-600 mt-1">
            Collecting all case data and building the valuation report.
          </p>
        </div>
      )}

      {activeUrl && !generating && (
        <div className="rounded-lg border bg-white shadow-sm p-8 text-center mb-4">
          <p className="text-sm font-semibold text-gray-900 mb-1">Report Generated</p>
          <p className="text-xs text-gray-500 mb-5">
            Preview in browser, or open in Microsoft Word to add signature and stamp.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link
              href={viewHref(caseId, activeReportId ?? undefined)}
              className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-6 py-3 text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors"
            >
              View Report
            </Link>
            <a
              href={activeUrl}
              download
              className="inline-flex items-center gap-2 rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white hover:bg-gray-700 transition-colors"
            >
              Download Report (.docx)
            </a>
          </div>
          <p className="text-xs text-gray-400 mt-3">Version {activeVersion}</p>
        </div>
      )}

      {!activeUrl && !generating && !loadingHistory && reports.length === 0 && (
        <div className="rounded-lg border bg-white p-12 text-center shadow-sm">
          <p className="text-sm font-semibold text-gray-900 mb-1">No reports generated yet</p>
          <p className="text-xs text-gray-500 mb-4">
            Click &quot;Generate Report&quot; to create a valuation report from the case data.
          </p>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
          >
            Generate Report
          </button>
        </div>
      )}

      {reports.length > 0 && (
        <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b bg-gray-50">
            <h2 className="text-sm font-semibold text-gray-900">Version History</h2>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium text-gray-600">Version</th>
                <th className="text-left px-4 py-2.5 font-medium text-gray-600">Status</th>
                <th className="text-left px-4 py-2.5 font-medium text-gray-600">Generated</th>
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {reports.map((rep) => (
                <tr
                  key={rep.id}
                  className={`hover:bg-gray-50 transition-colors ${activeVersion === rep.version ? "bg-blue-50" : ""}`}
                >
                  <td className="px-4 py-2.5 font-mono font-medium text-gray-900">v{rep.version}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-700 capitalize">
                      {rep.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-gray-600">{fmtDate(rep.generated_at)}</td>
                  <td className="px-4 py-2.5 text-right space-x-3">
                    <Link
                      href={viewHref(caseId, rep.id)}
                      className="text-xs text-gray-600 hover:text-gray-900 hover:underline"
                    >
                      View
                    </Link>
                    {rep.download_url && (
                      <a
                        href={rep.download_url}
                        download
                        className="text-xs text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        Download
                      </a>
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
