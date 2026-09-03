"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button, buttonVariants } from "@/components/ui/button"

const PURPOSE_OPTIONS = [
  { value: "housing_loan", label: "Housing Loan" },
  { value: "cc_limit", label: "CC Limit" },
  { value: "lap", label: "LAP (Loan Against Property)" },
]

const OWNERSHIP_OPTIONS = [
  { value: "present_owner", label: "Present Owner" },
  { value: "third_party_purchase", label: "Third Party Purchase" },
]

const PROPERTY_NATURE_OPTIONS = [
  { value: "residential", label: "Residential" },
  { value: "commercial", label: "Commercial" },
  { value: "industrial", label: "Industrial" },
  { value: "agricultural", label: "Agricultural" },
]

const today = new Date().toISOString().split("T")[0]

export default function NewCasePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [form, setForm] = useState({
    purpose_of_valuation: "housing_loan",
    ownership_situation: "present_owner",
    property_nature: "residential",
    road_widening_acres: "",
    bank_name: "",
    bank_branch: "",
    bank_ref_number: "",
    purpose_of_val: "",
    property_address: "",
    plot_number: "",
    colony_name: "",
    tehsil: "",
    district: "",
    state: "Uttar Pradesh",
    owner_names: "",
    date_received: today,
  })

  function set(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const isAgri = form.property_nature === "agricultural"
  const [khasra, setKhasra] = useState<{ khasra_no: string; area_acres: string }[]>([
    { khasra_no: "", area_acres: "" },
  ])
  function setKhasraRow(i: number, field: "khasra_no" | "area_acres", value: string) {
    setKhasra((rows) => rows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)))
  }
  function addKhasra() {
    setKhasra((rows) => [...rows, { khasra_no: "", area_acres: "" }])
  }
  function removeKhasra(i: number) {
    setKhasra((rows) => (rows.length > 1 ? rows.filter((_, idx) => idx !== i) : rows))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, khasra_lines: isAgri ? khasra : [] }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? "Failed to create case")
        setLoading(false)
        return
      }

      const created = await res.json()
      router.push(`/cases/${created.id}`)
    } catch {
      setError("Network error — please try again")
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">New Case</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Fill in the details to create a new valuation case
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Bank Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="purpose_of_valuation">Purpose of Valuation</Label>
                <select
                  id="purpose_of_valuation"
                  value={form.purpose_of_valuation}
                  onChange={(e) => set("purpose_of_valuation", e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  required
                >
                  {PURPOSE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ownership_situation">Ownership Situation</Label>
                <select
                  id="ownership_situation"
                  value={form.ownership_situation}
                  onChange={(e) => set("ownership_situation", e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  required
                >
                  {OWNERSHIP_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="property_nature">Property Nature</Label>
                <select
                  id="property_nature"
                  value={form.property_nature}
                  onChange={(e) => set("property_nature", e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  required
                >
                  {PROPERTY_NATURE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bank_name">Bank Name</Label>
              <Input
                id="bank_name"
                value={form.bank_name}
                onChange={(e) => set("bank_name", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bank_branch">Bank Branch</Label>
              <Input
                id="bank_branch"
                value={form.bank_branch}
                onChange={(e) => set("bank_branch", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bank_ref_number">Bank Reference Number</Label>
              <Input
                id="bank_ref_number"
                value={form.bank_ref_number}
                onChange={(e) => set("bank_ref_number", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="purpose_of_val">Purpose Notes (optional)</Label>
              <Input
                id="purpose_of_val"
                value={form.purpose_of_val}
                onChange={(e) => set("purpose_of_val", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Property Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="property_address">Property Address</Label>
              <Input
                id="property_address"
                value={form.property_address}
                onChange={(e) => set("property_address", e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="plot_number">Plot Number</Label>
                <Input
                  id="plot_number"
                  value={form.plot_number}
                  onChange={(e) => set("plot_number", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="colony_name">Colony / Society Name</Label>
                <Input
                  id="colony_name"
                  value={form.colony_name}
                  onChange={(e) => set("colony_name", e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tehsil">Tehsil</Label>
                <Input
                  id="tehsil"
                  value={form.tehsil}
                  onChange={(e) => set("tehsil", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="district">District</Label>
                <Input
                  id="district"
                  value={form.district}
                  onChange={(e) => set("district", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="state">State</Label>
                <Input
                  id="state"
                  value={form.state}
                  onChange={(e) => set("state", e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {isAgri && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Land Parcels (Khasra)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {khasra.map((row, i) => (
                <div key={i} className="flex gap-2 items-end">
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor={`khasra_no_${i}`}>Khasra No.</Label>
                    <Input
                      id={`khasra_no_${i}`}
                      value={row.khasra_no}
                      onChange={(e) => setKhasraRow(i, "khasra_no", e.target.value)}
                    />
                  </div>
                  <div className="w-32 space-y-1.5">
                    <Label htmlFor={`area_acres_${i}`}>Area (acres)</Label>
                    <Input
                      id={`area_acres_${i}`}
                      type="number"
                      step="any"
                      value={row.area_acres}
                      onChange={(e) => setKhasraRow(i, "area_acres", e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => removeKhasra(i)}
                    disabled={khasra.length === 1}
                  >
                    ×
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addKhasra}>
                + Add Khasra
              </Button>
              <div className="w-48 space-y-1.5">
                <Label htmlFor="road_widening_acres">Road Widening (acres)</Label>
                <Input
                  id="road_widening_acres"
                  type="number"
                  step="any"
                  value={form.road_widening_acres}
                  onChange={(e) => set("road_widening_acres", e.target.value)}
                />
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Owner & Date</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="owner_names">
                Owner Name(s) — separate multiple with comma
              </Label>
              <Input
                id="owner_names"
                value={form.owner_names}
                onChange={(e) => set("owner_names", e.target.value)}
                placeholder="e.g. Ramesh Kumar, Sunita Devi"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="date_received">Date Received</Label>
              <Input
                id="date_received"
                type="date"
                value={form.date_received}
                onChange={(e) => set("date_received", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex gap-3">
          <Button type="submit" disabled={loading}>
            {loading ? "Creating..." : "Create Case"}
          </Button>
          <Link href="/cases" className={buttonVariants({ variant: "outline" })}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
