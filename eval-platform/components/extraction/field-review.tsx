"use client"

import { useCallback, useEffect, useState } from "react"

const DOC_TYPE_LABELS: Record<string, string> = {
  sale_deed: "Sale Deed",
  agreement_to_sale: "Agreement to Sale",
  map_certificate_written: "Map Certificate (Written)",
  map_certificate_digital: "Map Certificate (Digital)",
}

const CONFIDENCE_COLORS: Record<string, string> = {
  high: "bg-green-100 text-green-700",
  medium: "bg-yellow-100 text-yellow-700",
  low: "bg-red-100 text-red-700",
  unreadable: "bg-gray-100 text-gray-500",
}

interface FieldData {
  id: string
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

interface Props {
  caseId: string
}

export function FieldReview({ caseId }: Props) {
  const [groups, setGroups] = useState<FieldGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [editedValues, setEditedValues] = useState<Record<string, string>>({})

  const fetchFields = useCallback(async () => {
    try {
      const res = await fetch(`/api/cases/${caseId}/fields`)
      console.log("[FieldReview] fetch status:", res.status)
      if (res.ok) {
        const data: FieldGroup[] = await res.json()
        console.log("[FieldReview] groups received:", data.length, "total fields:", data.flatMap(g => g.fields).length)
        setGroups(data)
      }
    } finally {
      setLoading(false)
    }
  }, [caseId])

  // Initial fetch
  useEffect(() => {
    setLoading(true)
    fetchFields()
  }, [fetchFields])

  const allFields = groups.flatMap((g) => g.fields)
  const totalCount = allFields.length

  // Auto-poll every 5s when no fields yet — extraction may have just completed
  useEffect(() => {
    if (loading) return
    if (totalCount > 0) return
    const timer = setTimeout(fetchFields, 5000)
    return () => clearTimeout(timer)
  }, [loading, totalCount, fetchFields])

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

  function handleVerifyChange(field: FieldData, checked: boolean) {
    patchField(field.id, { is_verified: checked })
  }

  const verifiedCount = allFields.filter((f) => f.is_verified).length
  const needReviewCount = totalCount - verifiedCount

  return (
    <div className="space-y-4">
      {/* Header with refresh button */}
      <div className="flex items-center justify-between">
        {!loading && totalCount > 0 && (
          <div className="flex gap-4 text-xs text-gray-500">
            <span>
              <span className="font-semibold text-gray-700">{totalCount}</span> fields extracted
            </span>
            <span>
              <span className="font-semibold text-green-700">{verifiedCount}</span> verified
            </span>
            <span>
              <span className="font-semibold text-amber-700">{needReviewCount}</span> need review
            </span>
          </div>
        )}
        {!loading && (
          <button
            onClick={() => { setLoading(true); fetchFields() }}
            className="ml-auto text-xs text-gray-400 hover:text-gray-600 transition-colors"
          >
            Refresh
          </button>
        )}
      </div>

      {loading && (
        <p className="text-sm text-gray-400 py-4">Loading extracted fields...</p>
      )}

      {!loading && totalCount === 0 && (
        <p className="text-sm text-gray-400 py-4">
          No fields extracted yet. Click &ldquo;Extract&rdquo; on a document above to start.
          Checking again in 5 seconds...
        </p>
      )}

      {!loading && totalCount > 0 && groups.map((group) => (
        <div key={group.document_id}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">
            {DOC_TYPE_LABELS[group.document_type] ?? group.document_type}
          </h3>
          <div className="divide-y rounded-lg border bg-white">
            {group.fields.map((field) => {
              const displayValue =
                editedValues[field.id] !== undefined
                  ? editedValues[field.id]
                  : (field.verified_value ?? field.field_value ?? "")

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
                          <span className="text-xs text-gray-400">p.{field.source_page}</span>
                        )}
                        {field.was_corrected && (
                          <span className="text-xs text-blue-500">edited</span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={displayValue}
                        onChange={(e) =>
                          setEditedValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        onBlur={() => handleBlur(field)}
                        className="w-full rounded border border-gray-200 px-2 py-1 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                        placeholder="—"
                      />
                      {field.confidence_reason && (
                        <p className="mt-0.5 text-xs text-gray-400">{field.confidence_reason}</p>
                      )}
                    </div>
                    <label className="flex items-center gap-1.5 mt-1 shrink-0 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={field.is_verified}
                        onChange={(e) => handleVerifyChange(field, e.target.checked)}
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
  )
}
