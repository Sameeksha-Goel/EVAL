"use client"

import { useState } from "react"
import Link from "next/link"

interface CaseContext {
  id: string
  case_number: string
  property_address: string | null
  owner_names: string[]
  bank_name: string | null
  bank_branch: string | null
  bank_ref_number: string | null
  ownership_situation: string | null
  firm: {
    name: string
    address: string | null
    city: string | null
    phone: string | null
    email: string | null
    valuer_name: string | null
    gstin: string | null
  }
}

interface InvoiceData {
  id: string
  invoice_number: string
  amount: number | null
  gst_amount: number | null
  total_amount: number | null
  status: string
  issued_at: string | null
  paid_at: string | null
  payment_method: string | null
}

interface Props {
  caseContext: CaseContext
  initialInvoice: InvoiceData | null
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  sent: "bg-blue-100 text-blue-700",
  paid: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
}

function fmtINR(n: number | null | undefined): string {
  if (n == null) return "—"
  const str = Math.round(n).toString()
  const len = str.length
  if (len <= 3) return "Rs. " + str + ".00"
  let result = str.substring(len - 3)
  let rem = str.substring(0, len - 3)
  while (rem.length > 2) {
    result = rem.substring(rem.length - 2) + "," + result
    rem = rem.substring(0, rem.length - 2)
  }
  if (rem) result = rem + "," + result
  return "Rs. " + result + ".00"
}

function fmtDate(s: string | null | undefined): string {
  if (!s) return "—"
  return new Date(s).toLocaleDateString("en-IN", {
    day: "2-digit", month: "long", year: "numeric",
  })
}

export function InvoiceView({ caseContext: c, initialInvoice }: Props) {
  const [invoice, setInvoice] = useState<InvoiceData | null>(initialInvoice)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editAmount, setEditAmount] = useState("")
  const [showEditAmount, setShowEditAmount] = useState(false)
  const [showPayForm, setShowPayForm] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState("NEFT")

  async function api(url: string, method: string, body?: object) {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string }
        setError(d.error ?? "Request failed.")
        return null
      }
      const d = await res.json() as { invoice: InvoiceData }
      return d.invoice
    } catch {
      setError("An unexpected error occurred.")
      return null
    } finally {
      setLoading(false)
    }
  }

  async function handleGenerate() {
    const inv = await api(`/api/cases/${c.id}/invoice`, "POST")
    if (inv) setInvoice(inv)
  }

  async function handleMarkSent() {
    if (!invoice) return
    const inv = await api(`/api/invoices/${invoice.id}`, "PATCH", { status: "sent" })
    if (inv) setInvoice(inv)
  }

  async function handleMarkPaid() {
    if (!invoice) return
    const inv = await api(`/api/invoices/${invoice.id}`, "PATCH", {
      status: "paid",
      payment_method: paymentMethod,
    })
    if (inv) { setInvoice(inv); setShowPayForm(false) }
  }

  async function handleUpdateAmount() {
    if (!invoice) return
    const amount = parseFloat(editAmount)
    if (isNaN(amount) || amount <= 0) { setError("Enter a valid amount."); return }
    const inv = await api(`/api/invoices/${invoice.id}`, "PATCH", { amount })
    if (inv) { setInvoice(inv); setShowEditAmount(false); setEditAmount("") }
  }

  // ── No invoice yet ────────────────────────────────────────────────────────
  if (!invoice) {
    return (
      <div className="rounded-lg border bg-white p-12 text-center shadow-sm max-w-md mx-auto mt-8">
        <p className="text-sm font-semibold text-gray-900 mb-1">No invoice yet</p>
        <p className="text-xs text-gray-500 mb-6">
          Generate an invoice for case {c.case_number}.
          Default amount based on case type will be applied.
        </p>
        {error && <p className="text-xs text-red-600 mb-3">{error}</p>}
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          {loading ? "Generating…" : "Generate Invoice"}
        </button>
      </div>
    )
  }

  // ── Invoice exists ─────────────────────────────────────────────────────────
  return (
    <div className="max-w-2xl">
      {error && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 mb-4">
          {error}
        </div>
      )}

      {/* Action bar */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
            STATUS_STYLES[invoice.status] ?? "bg-gray-100 text-gray-700"
          }`}
        >
          {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
        </span>

        {invoice.status === "draft" && (
          <>
            <button
              onClick={() => setShowEditAmount(!showEditAmount)}
              className="text-xs border border-gray-300 rounded-md px-3 py-1.5 hover:bg-gray-50 transition-colors"
            >
              Edit Amount
            </button>
            <button
              onClick={handleMarkSent}
              disabled={loading}
              className="text-xs rounded-md bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {loading ? "…" : "Mark as Sent"}
            </button>
          </>
        )}

        {invoice.status === "sent" && (
          <button
            onClick={() => setShowPayForm(!showPayForm)}
            className="text-xs rounded-md bg-green-600 px-3 py-1.5 font-medium text-white hover:bg-green-700 transition-colors"
          >
            Mark as Paid
          </button>
        )}

        <Link
          href={`/cases/${c.id}`}
          className="ml-auto text-xs text-gray-500 hover:text-gray-700"
        >
          ← Back to Case
        </Link>
      </div>

      {/* Edit amount inline */}
      {showEditAmount && invoice.status === "draft" && (
        <div className="rounded-md border bg-gray-50 px-4 py-3 mb-4 flex items-center gap-3">
          <label className="text-xs font-medium text-gray-600 shrink-0">New Amount (₹):</label>
          <input
            type="number"
            value={editAmount}
            onChange={(e) => setEditAmount(e.target.value)}
            placeholder={String(invoice.amount ?? "")}
            className="flex-1 rounded border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
          />
          <button
            onClick={handleUpdateAmount}
            disabled={loading}
            className="text-xs rounded-md bg-gray-900 px-3 py-1.5 font-medium text-white hover:bg-gray-700 disabled:opacity-50"
          >
            Update
          </button>
          <button
            onClick={() => setShowEditAmount(false)}
            className="text-xs text-gray-500 hover:text-gray-700"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Payment form */}
      {showPayForm && invoice.status === "sent" && (
        <div className="rounded-md border bg-green-50 px-4 py-3 mb-4 flex items-center gap-3">
          <label className="text-xs font-medium text-gray-700 shrink-0">Payment Method:</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="flex-1 rounded border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
          >
            <option value="NEFT">NEFT</option>
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Cheque">Cheque</option>
          </select>
          <button
            onClick={handleMarkPaid}
            disabled={loading}
            className="text-xs rounded-md bg-green-600 px-3 py-1.5 font-medium text-white hover:bg-green-700 disabled:opacity-50"
          >
            {loading ? "…" : "Confirm Paid"}
          </button>
          <button
            onClick={() => setShowPayForm(false)}
            className="text-xs text-gray-500 hover:text-gray-700"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Invoice card */}
      <div className="rounded-lg border bg-white shadow-sm overflow-hidden print:shadow-none">
        {/* Header */}
        <div className="bg-gray-900 text-white px-6 py-5 flex justify-between items-start">
          <div>
            <p className="text-lg font-bold">{c.firm.name}</p>
            {c.firm.address && <p className="text-xs text-gray-300 mt-0.5">{c.firm.address}</p>}
            {c.firm.city && <p className="text-xs text-gray-300">{c.firm.city}</p>}
            {c.firm.phone && <p className="text-xs text-gray-300 mt-0.5">{c.firm.phone}</p>}
            {c.firm.email && <p className="text-xs text-gray-300">{c.firm.email}</p>}
          </div>
          <div className="text-right">
            <p className="text-2xl font-black tracking-tight">INVOICE</p>
            <p className="text-xs text-gray-300 mt-1 font-mono">{invoice.invoice_number}</p>
            {invoice.issued_at && (
              <p className="text-xs text-gray-300 mt-0.5">Issued: {fmtDate(invoice.issued_at)}</p>
            )}
            {invoice.paid_at && (
              <p className="text-xs text-green-300 mt-0.5">Paid: {fmtDate(invoice.paid_at)}</p>
            )}
          </div>
        </div>

        {/* Billed to + property */}
        <div className="grid grid-cols-2 gap-0 border-b">
          <div className="px-6 py-4 border-r">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Billed To</p>
            <p className="text-sm font-semibold text-gray-900">{c.bank_name ?? "—"}</p>
            {c.bank_branch && <p className="text-xs text-gray-600 mt-0.5">{c.bank_branch}</p>}
            {c.bank_ref_number && (
              <p className="text-xs text-gray-500 mt-0.5">Ref: {c.bank_ref_number}</p>
            )}
          </div>
          <div className="px-6 py-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Property / Client</p>
            <p className="text-sm font-semibold text-gray-900 leading-tight">
              {c.owner_names.length > 0 ? c.owner_names.join(" & ") : "—"}
            </p>
            {c.property_address && (
              <p className="text-xs text-gray-500 mt-0.5 leading-tight">{c.property_address}</p>
            )}
            <p className="text-xs text-gray-400 mt-1 font-mono">{c.case_number}</p>
          </div>
        </div>

        {/* Line items */}
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-6 py-2.5 font-medium text-gray-600">Description</th>
              <th className="text-right px-6 py-2.5 font-medium text-gray-600">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            <tr>
              <td className="px-6 py-4">
                <p className="font-medium text-gray-900">Property Valuation Report</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Professional valuation services for mortgage / loan purpose
                </p>
                <p className="text-xs text-gray-400 mt-0.5 font-mono">{c.case_number}</p>
              </td>
              <td className="px-6 py-4 text-right font-semibold text-gray-900">
                {fmtINR(invoice.amount)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Totals */}
        <div className="border-t">
          <div className="flex justify-end">
            <div className="w-72">
              <div className="flex justify-between px-6 py-2 text-sm text-gray-600">
                <span>Sub-total</span>
                <span>{fmtINR(invoice.amount)}</span>
              </div>
              <div className="flex justify-between px-6 py-2 text-sm text-gray-600 border-t">
                <span>GST @ 18%</span>
                <span>{fmtINR(invoice.gst_amount)}</span>
              </div>
              <div className="flex justify-between px-6 py-3 font-bold text-gray-900 border-t bg-gray-50">
                <span>Total</span>
                <span className="text-base">{fmtINR(invoice.total_amount)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t px-6 py-3 bg-gray-50 flex justify-between items-center">
          {c.firm.gstin ? (
            <p className="text-xs text-gray-500">GSTIN: {c.firm.gstin}</p>
          ) : (
            <span />
          )}
          {invoice.payment_method && (
            <p className="text-xs text-gray-500">
              Payment via {invoice.payment_method}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
