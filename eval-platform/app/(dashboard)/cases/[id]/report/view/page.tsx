"use client"

import { useEffect, useRef, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import Link from "next/link"

export default function ReportViewPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const caseId = params.id as string
  const reportId = searchParams.get("reportId")

  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function render() {
      setLoading(true)
      setError(null)
      try {
        const url = `/api/cases/${caseId}/report/preview${reportId ? `?reportId=${reportId}` : ""}`
        const res = await fetch(url)
        if (!res.ok) {
          const data = await res.json().catch(() => ({})) as { error?: string }
          throw new Error(data.error ?? "Failed to load report.")
        }
        const buffer = await res.arrayBuffer()
        const { renderAsync } = await import("docx-preview")
        if (cancelled || !containerRef.current) return
        containerRef.current.innerHTML = ""
        await renderAsync(buffer, containerRef.current, undefined, {
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
        })
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to render report.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    render()
    return () => {
      cancelled = true
    }
  }, [caseId, reportId])

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <Link href={`/cases/${caseId}/report`} className="text-sm text-gray-500 hover:text-gray-700">
          ← Back to Report
        </Link>
        <a
          href={`/api/cases/${caseId}/report/preview${reportId ? `?reportId=${reportId}` : ""}`}
          download
          className="text-sm text-blue-600 hover:underline"
        >
          Download .docx
        </a>
      </div>

      {loading && (
        <div className="rounded-lg border bg-white p-8 text-center text-sm text-gray-500 shadow-sm">
          Loading report…
        </div>
      )}

      {error && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 mb-4">
          {error}
        </div>
      )}

      <div ref={containerRef} className="docx-preview-container" />
    </div>
  )
}
