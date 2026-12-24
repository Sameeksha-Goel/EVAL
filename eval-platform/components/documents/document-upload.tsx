"use client"

import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const DOC_TYPES = [
  { value: "sale_deed", label: "Sale Deed" },
  { value: "agreement_to_sale", label: "Agreement to Sale" },
  { value: "map_certificate_written", label: "Map Certificate (Written)" },
  { value: "map_certificate_digital", label: "Map Certificate (Digital)" },
  { value: "approved_map_drawing", label: "Approved Map Drawing" },
  { value: "nec", label: "NEC" },
  { value: "bank_letter", label: "Bank Letter" },
  { value: "key_plan", label: "Key Plan / Location Map" },
  { value: "google_map", label: "Google Maps Screenshot" },
  { value: "circle_rate_doc", label: "Circle Rate Page(s)" },
  { value: "other", label: "Other" },
]

/** Appended to the report as enclosure pages; must be images (Phase 1 does not rasterise PDFs). */
const ENCLOSURE_TYPES = ["key_plan", "google_map", "circle_rate_doc"]

interface Props {
  caseId: string
  onUploadComplete: (documentId: string) => void
}

export function DocumentUpload({ caseId, onUploadComplete }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [docType, setDocType] = useState("sale_deed")
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  async function handleUpload() {
    if (!file) {
      setError("Please select a file first")
      return
    }
    setLoading(true)
    setError("")

    try {
      // Step 1: Get presigned URL and create DB record
      const metaRes = await fetch(`/api/cases/${caseId}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type,
          documentType: docType,
        }),
      })

      if (!metaRes.ok) {
        const data = await metaRes.json().catch(() => ({}))
        throw new Error(data.error ?? "Failed to initiate upload")
      }

      const { documentId, uploadUrl } = await metaRes.json()

      // Step 2: PUT directly to S3
      const s3Res = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      })

      if (!s3Res.ok) {
        throw new Error("Failed to upload file to storage")
      }

      // Reset form
      setFile(null)
      if (fileRef.current) fileRef.current.value = ""

      onUploadComplete(documentId)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-lg border bg-gray-50 p-4 space-y-3">
      <h3 className="text-sm font-semibold text-gray-900">Upload Document</h3>

      <div className="space-y-1.5">
        <Label className="text-xs">Document Type</Label>
        <Select value={docType} onValueChange={(v) => { if (v) setDocType(v) }}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DOC_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">{ENCLOSURE_TYPES.includes(docType) ? "Image (JPG / PNG)" : "File (PDF or image)"}</Label>
        {ENCLOSURE_TYPES.includes(docType) && (
          <p className="text-xs text-gray-500">Attached to the report as an enclosure page. Upload one image per page.</p>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={ENCLOSURE_TYPES.includes(docType) ? "image/*" : "application/pdf,image/*"}
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null)
            setError("")
          }}
          className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-gray-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-gray-700 cursor-pointer"
        />
      </div>

      {file && (
        <p className="text-xs text-gray-500">
          {file.name} ({(file.size / 1024).toFixed(0)} KB)
        </p>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}

      <Button
        type="button"
        size="sm"
        onClick={handleUpload}
        disabled={loading || !file}
      >
        {loading ? "Uploading..." : "Upload"}
      </Button>
    </div>
  )
}
