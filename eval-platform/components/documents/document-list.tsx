"use client"

import { useCallback, useEffect, useState } from "react"

const DOC_TYPE_LABELS: Record<string, string> = {
  sale_deed: "Sale Deed",
  agreement_to_sale: "Agreement to Sale",
  map_certificate_written: "Map Certificate (Written)",
  map_certificate_digital: "Map Certificate (Digital)",
  approved_map_drawing: "Approved Map Drawing",
  site_visit_photos: "Site Visit Photos",
  nec: "NEC",
  bank_letter: "Bank Letter",
  other: "Other",
}

const OCR_STATUS_COLORS: Record<string, string> = {
  pending: "bg-gray-100 text-gray-600",
  processing: "bg-blue-100 text-blue-700",
  completed: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
}

const EXTRACTABLE_TYPES = new Set([
  "sale_deed",
  "agreement_to_sale",
  "map_certificate_written",
  "map_certificate_digital",
])

interface Document {
  id: string
  document_type: string
  file_name: string
  file_size_bytes: number | null
  uploaded_at: string
  ocr_status: string
}

function formatSize(bytes: number | null): string {
  if (!bytes) return "—"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

interface Props {
  caseId: string
  refreshKey: number
}

export function DocumentList({ caseId, refreshKey }: Props) {
  const [docs, setDocs] = useState<Document[]>([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [extractingId, setExtractingId] = useState<string | null>(null)

  const fetchDocs = useCallback(async () => {
    try {
      const res = await fetch(`/api/cases/${caseId}/documents`)
      if (res.ok) setDocs(await res.json())
    } catch {
      // ignore network errors during polling
    }
  }, [caseId])

  useEffect(() => {
    setLoading(true)
    fetchDocs().finally(() => setLoading(false))
  }, [caseId, refreshKey, fetchDocs])

  // Poll every 3s while any document is processing
  useEffect(() => {
    if (!docs.some((d) => d.ocr_status === "processing")) return
    const timer = setTimeout(fetchDocs, 3000)
    return () => clearTimeout(timer)
  }, [docs, fetchDocs])

  async function handleExtract(id: string) {
    setExtractingId(id)
    try {
      await fetch(`/api/documents/${id}/extract`, { method: "POST" })
      await fetchDocs()
    } finally {
      setExtractingId(null)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this document?")) return
    setDeletingId(id)
    try {
      await fetch(`/api/documents/${id}`, { method: "DELETE" })
      setDocs((prev) => prev.filter((d) => d.id !== id))
    } finally {
      setDeletingId(null)
    }
  }

  if (loading) {
    return <p className="text-sm text-gray-400 py-4">Loading documents...</p>
  }

  if (docs.length === 0) {
    return <p className="text-sm text-gray-400 py-4">No documents uploaded yet.</p>
  }

  return (
    <div className="divide-y">
      {docs.map((doc) => (
        <div key={doc.id} className="flex items-center justify-between py-3 gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                {DOC_TYPE_LABELS[doc.document_type] ?? doc.document_type}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                  OCR_STATUS_COLORS[doc.ocr_status] ?? "bg-gray-100 text-gray-600"
                }`}
              >
                {doc.ocr_status === "processing" ? "Extracting..." : doc.ocr_status}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-gray-900 truncate">{doc.file_name}</p>
            <p className="text-xs text-gray-400 mt-0.5">
              {formatSize(doc.file_size_bytes)} ·{" "}
              {new Date(doc.uploaded_at).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {EXTRACTABLE_TYPES.has(doc.document_type) && doc.ocr_status !== "processing" && (
              <button
                onClick={() => handleExtract(doc.id)}
                disabled={extractingId === doc.id}
                className="text-xs text-blue-600 hover:text-blue-800 transition-colors disabled:opacity-40"
              >
                {extractingId === doc.id ? "Starting..." : "Extract"}
              </button>
            )}
            <button
              onClick={() => handleDelete(doc.id)}
              disabled={deletingId === doc.id}
              className="text-xs text-gray-400 hover:text-red-600 transition-colors disabled:opacity-40"
            >
              {deletingId === doc.id ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
