"use client"

import { useState } from "react"
import { DocumentUpload } from "./document-upload"
import { DocumentList } from "./document-list"

interface Props {
  caseId: string
}

export function DocumentSection({ caseId }: Props) {
  const [refreshKey, setRefreshKey] = useState(0)

  return (
    <div className="space-y-4">
      <DocumentUpload
        caseId={caseId}
        onUploadComplete={() => setRefreshKey((k) => k + 1)}
      />
      <DocumentList caseId={caseId} refreshKey={refreshKey} />
    </div>
  )
}
