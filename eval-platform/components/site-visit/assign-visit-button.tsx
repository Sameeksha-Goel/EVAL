"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"

interface Props {
  caseId: string
}

export function AssignVisitButton({ caseId }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleAssign() {
    setLoading(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/site-visit`, { method: "POST" })
      if (res.ok) {
        router.push(`/cases/${caseId}/site-visit`)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      onClick={handleAssign}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700 transition-colors disabled:opacity-40 shrink-0"
    >
      {loading ? "Assigning..." : "Assign Site Visit"}
    </button>
  )
}
