import { auth } from "@/auth"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"
import { DocumentSection } from "@/components/documents/document-section"
import { FieldReview } from "@/components/extraction/field-review"
import { AssignVisitButton } from "@/components/site-visit/assign-visit-button"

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

const STATUS_COLORS: Record<string, string> = {
  received: "bg-blue-100 text-blue-700",
  documents_pending: "bg-yellow-100 text-yellow-700",
  extraction_in_progress: "bg-orange-100 text-orange-700",
  extraction_review: "bg-orange-100 text-orange-700",
  site_visit_pending: "bg-purple-100 text-purple-700",
  site_visit_done: "bg-indigo-100 text-indigo-700",
  drafting: "bg-cyan-100 text-cyan-700",
  valuer_review: "bg-amber-100 text-amber-700",
  submitted: "bg-teal-100 text-teal-700",
  revision_requested: "bg-red-100 text-red-700",
  completed: "bg-green-100 text-green-700",
  invoiced: "bg-emerald-100 text-emerald-700",
}

const PURPOSE_LABELS: Record<string, string> = {
  housing_loan: "Housing Loan",
  cc_limit: "CC Limit",
  lap: "LAP",
}

const OWNERSHIP_LABELS: Record<string, string> = {
  present_owner: "Present Owner",
  third_party_purchase: "Third Party Purchase",
}

const NATURE_LABELS: Record<string, string> = {
  residential: "Residential",
  commercial: "Commercial",
  industrial: "Industrial",
  agricultural: "Agricultural",
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">{label}</p>
      <p className="mt-0.5 text-sm text-gray-900">{value || "—"}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-gray-900 mb-4">{title}</h2>
      {children}
    </div>
  )
}

export default async function CaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const session = await auth()
  if (!session) return null

  const [c, totalFields, verifiedFields, siteVisit, invoice] = await Promise.all([
    prisma.case.findUnique({ where: { id } }),
    prisma.extractedField.count({ where: { case_id: id } }),
    prisma.extractedField.count({ where: { case_id: id, is_verified: true } }),
    prisma.siteVisit.findFirst({
      where: { case_id: id },
      select: {
        id: true,
        status: true,
        scheduled_date: true,
        visited_at: true,
        assignee: { select: { name: true } },
      },
    }),
    prisma.invoice.findFirst({
      where: { case_id: id },
      select: { invoice_number: true, status: true },
    }),
  ])

  if (!c || c.firm_id !== session.user.firm_id) {
    return (
      <div className="text-center py-24">
        <p className="text-gray-500 text-sm">Case not found.</p>
        <Link href="/cases" className="mt-4 inline-block text-sm text-blue-600 hover:underline">
          ← Back to Cases
        </Link>
      </div>
    )
  }

  const fmt = (d: Date | null) =>
    d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : null

  return (
    <div className="max-w-3xl">
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold font-mono text-gray-900">{c.case_number}</h1>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                STATUS_COLORS[c.status] ?? "bg-gray-100 text-gray-700"
              }`}
            >
              {STATUS_LABELS[c.status] ?? c.status}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Created {new Date(c.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
          </p>
        </div>
        <Link href="/cases" className="text-sm text-gray-500 hover:text-gray-700 transition-colors">
          ← All Cases
        </Link>
      </div>

      <div className="space-y-4">
        <Section title="Bank Details">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <Field label="Purpose of Valuation" value={c.purpose_of_valuation ? PURPOSE_LABELS[c.purpose_of_valuation] ?? c.purpose_of_valuation : null} />
            <Field label="Ownership Situation" value={c.ownership_situation ? OWNERSHIP_LABELS[c.ownership_situation] ?? c.ownership_situation : null} />
            <Field label="Property Nature" value={c.property_nature ? NATURE_LABELS[c.property_nature] ?? c.property_nature : null} />
            <Field label="Bank Name" value={c.bank_name} />
            <Field label="Branch" value={c.bank_branch} />
            <Field label="Bank Reference No." value={c.bank_ref_number} />
            <Field label="Purpose Notes" value={c.purpose_of_val} />
          </div>
        </Section>

        <Section title="Property Details">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <div className="col-span-2">
              <Field label="Property Address" value={c.property_address} />
            </div>
            <Field label="Plot Number" value={c.plot_number} />
            <Field label="Colony / Society" value={c.colony_name} />
            <Field label="Tehsil" value={c.tehsil} />
            <Field label="District" value={c.district} />
            <Field label="State" value={c.state} />
          </div>
        </Section>

        <Section title="Owner(s)">
          {c.owner_names.length > 0 ? (
            <ul className="space-y-1">
              {c.owner_names.map((name, i) => (
                <li key={i} className="text-sm text-gray-900">
                  {name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">—</p>
          )}
        </Section>

        <Section title="Dates">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <Field label="Date Received" value={fmt(c.date_received)} />
            <Field label="Date Inspection" value={fmt(c.date_inspection)} />
            <Field label="Date Valuation" value={fmt(c.date_valuation)} />
            <Field label="Date Submitted" value={fmt(c.date_submitted)} />
          </div>
        </Section>

        <div className="rounded-lg border bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-gray-900">Documents</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Upload sale deed, maps, and other property documents
            </p>
          </div>
          <DocumentSection caseId={c.id} />
        </div>

        <div className="rounded-lg border bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Site Visit</h2>
              {siteVisit ? (
                <div className="mt-1 space-y-0.5">
                  <p className="text-xs text-gray-500">
                    Assigned to:{" "}
                    <span className="text-gray-700">{siteVisit.assignee?.name ?? "Unassigned"}</span>
                  </p>
                  {siteVisit.scheduled_date && (
                    <p className="text-xs text-gray-500">
                      Scheduled:{" "}
                      <span className="text-gray-700">
                        {new Date(siteVisit.scheduled_date).toLocaleDateString("en-IN")}
                      </span>
                    </p>
                  )}
                  {siteVisit.visited_at && (
                    <p className="text-xs text-gray-500">
                      Visited:{" "}
                      <span className="text-gray-700">
                        {new Date(siteVisit.visited_at).toLocaleDateString("en-IN")}
                      </span>
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-gray-500 mt-0.5">No site visit assigned</p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {siteVisit ? (
                <>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      siteVisit.status === "completed"
                        ? "bg-green-100 text-green-700"
                        : "bg-yellow-100 text-yellow-700"
                    }`}
                  >
                    {siteVisit.status === "completed" ? "Completed" : "Pending"}
                  </span>
                  <Link
                    href={`/cases/${c.id}/site-visit`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700 transition-colors"
                  >
                    Open Site Visit →
                  </Link>
                </>
              ) : (
                <AssignVisitButton caseId={c.id} />
              )}
            </div>
          </div>
        </div>

        <div className="rounded-lg border bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">AI Extracted Data</h2>
              {totalFields > 0 ? (
                <p className="text-xs text-gray-500 mt-0.5">
                  {totalFields} fields extracted ·{" "}
                  <span className="text-green-700">{verifiedFields} verified</span>
                  {totalFields - verifiedFields > 0 && (
                    <span className="text-amber-700"> · {totalFields - verifiedFields} need review</span>
                  )}
                </p>
              ) : (
                <p className="text-xs text-gray-500 mt-0.5">
                  Review and verify fields extracted from documents
                </p>
              )}
            </div>
            <Link
              href={`/cases/${c.id}/review`}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700 transition-colors shrink-0"
            >
              Review Extracted Fields →
            </Link>
          </div>
          <FieldReview caseId={c.id} />
        </div>

        <div className="rounded-lg border bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Valuation</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Enter land and construction rates to calculate market and guideline values
              </p>
            </div>
            <Link
              href={`/cases/${c.id}/valuation`}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700 transition-colors shrink-0"
            >
              Enter Valuation →
            </Link>
          </div>
        </div>

        <div className="rounded-lg border bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Report</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Generate a complete HTML valuation report with all case data
              </p>
            </div>
            <Link
              href={`/cases/${c.id}/report`}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700 transition-colors shrink-0"
            >
              Generate Report →
            </Link>
          </div>
        </div>

        <div className="rounded-lg border bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Invoice</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {invoice
                  ? `${invoice.invoice_number} · ${invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}`
                  : "No invoice generated yet"}
              </p>
            </div>
            <Link
              href={`/cases/${c.id}/invoice`}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700 transition-colors shrink-0"
            >
              {invoice ? "View Invoice →" : "Create Invoice →"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
