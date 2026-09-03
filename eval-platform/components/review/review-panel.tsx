"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { DocumentViewer } from "@/components/documents/document-viewer"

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

const CONFIDENCE_COLORS: Record<string, string> = {
  high: "bg-green-100 text-green-700",
  medium: "bg-yellow-100 text-yellow-700",
  low: "bg-red-100 text-red-700",
  unreadable: "bg-gray-100 text-gray-500",
}

interface DocInfo {
  id: string
  document_type: string
  file_name: string
  mime_type: string | null
  ocr_status: string
}

interface FieldData {
  id: string
  document_id: string
  field_name: string
  field_label: string | null
  field_value: string | null
  confidence: string | null
  confidence_score: number | null
  confidence_reason: string | null
  source_page: number | null
  is_verified: boolean
  verified_value: string | null
  was_corrected: boolean
}

interface FieldGroup {
  document_id: string
  document_type: string
  fields: FieldData[]
}

interface ViewerData {
  url: string
  mimeType: string | null
  fileName: string
}

interface Props {
  caseId: string
  caseNumber: string
  initialDocuments: DocInfo[]
}

export function ReviewPanel({ caseId, caseNumber, initialDocuments }: Props) {
  const [selectedDocId, setSelectedDocId] = useState<string>(initialDocuments[0]?.id ?? "")
  const [viewerData, setViewerData] = useState<ViewerData | null>(null)
  const [viewerLoading, setViewerLoading] = useState(false)
  const [viewerPage, setViewerPage] = useState<number | null>(null)

  const [groups, setGroups] = useState<FieldGroup[]>([])
  const [fieldsLoading, setFieldsLoading] = useState(true)
  const [editedValues, setEditedValues] = useState<Record<string, string>>({})

  // Fetch presigned URL when selected document changes
  useEffect(() => {
    if (!selectedDocId) return
    setViewerLoading(true)
    setViewerData(null)
    fetch(`/api/documents/${selectedDocId}/view`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ViewerData | null) => { if (data) setViewerData(data) })
      .finally(() => setViewerLoading(false))
  }, [selectedDocId])

  // Fetch extracted fields
  const fetchFields = useCallback(async () => {
    try {
      const res = await fetch(`/api/cases/${caseId}/fields`)
      if (res.ok) setGroups(await res.json())
    } finally {
      setFieldsLoading(false)
    }
  }, [caseId])

  useEffect(() => {
    setFieldsLoading(true)
    fetchFields()
  }, [fetchFields])

  const allFields = groups.flatMap((g) => g.fields)
  const totalCount = allFields.length

  // Auto-poll every 5s when no fields yet
  useEffect(() => {
    if (fieldsLoading) return
    if (totalCount > 0) return
    const timer = setTimeout(fetchFields, 5000)
    return () => clearTimeout(timer)
  }, [fieldsLoading, totalCount, fetchFields])

  async function patchField(id: string, data: Record<string, unknown>) {
    const res = await fetch(`/api/fields/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
    if (res.ok) {
      const updated = await res.json()
      setGroups((prev) =>
        prev.map((g) => ({
          ...g,
          fields: g.fields.map((f) => (f.id === id ? { ...f, ...updated } : f)),
        }))
      )
    }
  }

  function handleBlur(field: FieldData) {
    const editedVal = editedValues[field.id]
    if (editedVal === undefined) return
    const currentVal = field.verified_value ?? field.field_value ?? ""
    if (editedVal === currentVal) return
    patchField(field.id, { verified_value: editedVal, is_verified: false })
  }

  function handleDocumentSelect(docId: string) {
    setSelectedDocId(docId)
    setViewerPage(null)
  }

  function handlePageClick(page: number, documentId: string) {
    setSelectedDocId(documentId)
    setViewerPage(page)
  }

  const verifiedCount = allFields.filter((f) => f.is_verified).length
  const allVerified = totalCount > 0 && verifiedCount === totalCount

  // Build iframe src with optional page fragment
  const iframeSrc = viewerData
    ? viewerPage
      ? `${viewerData.url}#page=${viewerPage}`
      : viewerData.url
    : null

  return (
    <div className="-m-6 flex overflow-hidden" style={{ height: "100vh" }}>
      {/* LEFT PANEL — document viewer */}
      <div className="flex flex-col border-r bg-white overflow-hidden" style={{ width: "55%" }}>
        {/* Document selector */}
        <div className="px-4 py-3 border-b bg-gray-50 shrink-0">
          {initialDocuments.length === 0 ? (
            <p className="text-xs text-gray-400">No documents uploaded</p>
          ) : (
            <select
              value={selectedDocId}
              onChange={(e) => handleDocumentSelect(e.target.value)}
              className="w-full text-sm border rounded px-2 py-1.5 bg-white text-gray-900 focus:outline-none focus:border-gray-400"
            >
              {initialDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {DOC_TYPE_LABELS[doc.document_type] ?? doc.document_type} — {doc.file_name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Viewer */}
        <div className="flex-1 overflow-hidden">
          {viewerLoading && (
            <div className="flex items-center justify-center h-full text-sm text-gray-400">
              Loading document...
            </div>
          )}
          {!viewerLoading && iframeSrc && viewerData && (
            <DocumentViewer
              key={`${selectedDocId}-${viewerPage ?? 0}`}
              fileUrl={iframeSrc}
              mimeType={viewerData.mimeType}
              fileName={viewerData.fileName}
            />
          )}
          {!viewerLoading && !iframeSrc && (
            <div className="flex items-center justify-center h-full text-sm text-gray-400">
              {initialDocuments.length === 0
                ? "Upload documents to preview them here"
                : "Select a document above to preview"}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT PANEL — field review */}
      <div className="flex flex-col overflow-hidden bg-gray-50" style={{ width: "45%" }}>
        {/* Sticky header */}
        <div className="bg-white border-b px-5 py-4 shrink-0">
          <Link
            href={`/cases/${caseId}`}
            className="text-xs text-gray-500 hover:text-gray-700 mb-2 inline-block"
          >
            ← Back to Case
          </Link>
          <div className="flex items-baseline gap-2">
            <h1 className="text-base font-semibold text-gray-900">AI Extracted Data</h1>
            <span className="text-xs text-gray-400 font-mono">{caseNumber}</span>
          </div>

          {!fieldsLoading && totalCount > 0 && (
            <div className="flex gap-4 text-xs text-gray-500 mt-2">
              <span>
                <span className="font-semibold text-gray-700">{totalCount}</span> extracted
              </span>
              <span>
                <span className="font-semibold text-green-700">{verifiedCount}</span> verified
              </span>
              <span>
                <span className="font-semibold text-amber-700">{totalCount - verifiedCount}</span> need review
              </span>
              <button
                onClick={() => { setFieldsLoading(true); fetchFields() }}
                className="ml-auto text-gray-400 hover:text-gray-600 transition-colors"
              >
                Refresh
              </button>
            </div>
          )}

          {allVerified && (
            <div className="mt-2 rounded-md bg-green-50 border border-green-200 px-3 py-1.5 text-xs font-medium text-green-700">
              ✓ All fields verified
            </div>
          )}
        </div>

        {/* Scrollable fields */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {fieldsLoading && (
            <p className="text-sm text-gray-400 py-4">Loading extracted fields...</p>
          )}

          {!fieldsLoading && totalCount === 0 && (
            <p className="text-sm text-gray-400 py-4">
              No fields extracted yet. Click &ldquo;Extract&rdquo; on a document from the case page.
              Checking again in 5 seconds...
            </p>
          )}

          {!fieldsLoading &&
            groups.map((group) => (
              <div key={group.document_id}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">
                  {DOC_TYPE_LABELS[group.document_type] ?? group.document_type}
                </h3>
                <div className="divide-y rounded-lg border bg-white">
                  {group.fields.map((field) => {
                    const displayValue =
                      editedValues[field.id] !== undefined
                        ? editedValues[field.id]
                        : field.verified_value ?? field.field_value ?? ""

                    return (
                      <div key={field.id} className="px-4 py-3">
                        <div className="flex items-start gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="text-xs font-medium text-gray-700">
                                {field.field_label ?? field.field_name}
                              </span>
                              {field.confidence && (
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                    CONFIDENCE_COLORS[field.confidence] ?? "bg-gray-100 text-gray-500"
                                  }`}
                                >
                                  {field.confidence}
                                </span>
                              )}
                              {field.source_page != null && (
                                <button
                                  onClick={() => handlePageClick(field.source_page!, field.document_id)}
                                  className="text-xs text-blue-500 hover:text-blue-700 hover:underline"
                                  title="Jump to this page in the viewer"
                                >
                                  Source: p.{field.source_page}
                                </button>
                              )}
                              {field.was_corrected && (
                                <span className="text-xs text-blue-500">edited</span>
                              )}
                            </div>
                            <input
                              type="text"
                              value={displayValue}
                              onChange={(e) =>
                                setEditedValues((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                              onBlur={() => handleBlur(field)}
                              className="w-full rounded border border-gray-200 px-2 py-1 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                              placeholder="—"
                            />
                            {field.confidence_reason && (
                              <p className="mt-0.5 text-xs text-gray-400">
                                {field.confidence_reason}
                              </p>
                            )}
                          </div>
                          <label className="flex items-center gap-1.5 mt-1 shrink-0 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={field.is_verified}
                              onChange={(e) =>
                                patchField(field.id, { is_verified: e.target.checked })
                              }
                              className="h-3.5 w-3.5 rounded border-gray-300"
                            />
                            <span className="text-xs text-gray-500">Verified</span>
                          </label>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  )
}
