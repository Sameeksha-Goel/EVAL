"use client"

import { useState, useRef } from "react"

interface LineItem {
  id: number
  description: string
  value: string
}

interface FormState {
  land_circle_rate: string
  circle_rate_ref: string
  adopted_land_rate: string
  market_rate_basis: string
  construction_circle_rate: string
  construction_class: string
  gf_construction_rate: string
  ff_construction_rate: string
  boundary_wall_value: string
  depreciation_override: string
}

interface ResultsDisplay {
  circle_land_value: number | null
  circle_building_value: number | null
  circle_boundary_value: number | null
  guideline_value: number | null
  market_land_value: number | null
  gf_net: number | null
  ff_net: number | null
  extra_items_total: number | null
  amenities_total: number | null
  miscellaneous_total: number | null
  total_market_value: number | null
  fair_market_value: number | null
  realisable_value: number | null
  distress_value: number | null
}

interface SiteContext {
  area_sqmt: number | null
  gf_plinth_sqmt: number | null
  ff_plinth_sqmt: number | null
  year_built: number | null
  future_life_yrs: number | null
}

interface InitialInputs {
  land_circle_rate: number | null
  circle_rate_ref: string | null
  adopted_land_rate: number | null
  market_rate_basis: string | null
  construction_circle_rate: number | null
  construction_class: string | null
  gf_construction_rate: number | null
  ff_construction_rate: number | null
  boundary_wall_value: number | null
  depreciation_override: number | null
  comparable_found: boolean | null
  extra_items: unknown
  amenities: unknown
  miscellaneous: unknown
}

interface Props {
  caseId: string
  caseNumber: string
  siteContext: SiteContext
  initialInputs: InitialInputs | null
  initialResults: ResultsDisplay | null
}

function toStr(v: number | null | undefined): string {
  return v == null ? "" : String(v)
}

function parseItems(json: unknown): LineItem[] {
  if (!Array.isArray(json)) return []
  return json.map((item, i) => ({
    id: i,
    description: String((item as Record<string, unknown>).description ?? ""),
    value: String((item as Record<string, unknown>).value ?? ""),
  }))
}

function fmtINR(n: number | null | undefined): string {
  if (n == null) return "—"
  return "Rs. " + new Intl.NumberFormat("en-IN").format(Math.round(n))
}

function numInput(
  label: string,
  value: string,
  onChange: (v: string) => void,
  hint?: string
): React.ReactNode {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">
        {label}
        {hint && <span className="text-gray-400 font-normal ml-1">({hint})</span>}
      </label>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
      />
    </div>
  )
}

function textInput(
  label: string,
  value: string,
  onChange: (v: string) => void
): React.ReactNode {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
      />
    </div>
  )
}

function DynamicList({
  title,
  items,
  setItems,
  counter,
}: {
  title: string
  items: LineItem[]
  setItems: (items: LineItem[]) => void
  counter: React.MutableRefObject<number>
}) {
  function add() {
    counter.current += 1
    setItems([...items, { id: counter.current, description: "", value: "" }])
  }
  function remove(id: number) {
    setItems(items.filter((i) => i.id !== id))
  }
  function update(id: number, field: "description" | "value", val: string) {
    setItems(items.map((i) => (i.id === id ? { ...i, [field]: val } : i)))
  }

  return (
    <div className="rounded-lg border bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-gray-900 mb-3">{title}</h2>
      <div className="space-y-2">
        {items.map((item) => (
          <div key={item.id} className="flex gap-2 items-center">
            <input
              type="text"
              placeholder="Description"
              value={item.description}
              onChange={(e) => update(item.id, "description", e.target.value)}
              className="flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
            />
            <input
              type="number"
              placeholder="Value (₹)"
              value={item.value}
              onChange={(e) => update(item.id, "value", e.target.value)}
              className="w-36 rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
            />
            <button
              type="button"
              onClick={() => remove(item.id)}
              className="text-xs text-red-500 hover:text-red-700 px-1 py-1"
            >
              ✕
            </button>
          </div>
        ))}
        {items.length === 0 && (
          <p className="text-xs text-gray-400">No items added yet.</p>
        )}
      </div>
      <button
        type="button"
        onClick={add}
        className="mt-3 text-xs font-medium text-gray-700 border border-gray-300 rounded-md px-3 py-1.5 hover:bg-gray-50 transition-colors"
      >
        + Add Item
      </button>
    </div>
  )
}

function ResultRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between py-2 border-b border-gray-100 text-sm ${bold ? "font-semibold" : ""}`}>
      <span className="text-gray-600">{label}</span>
      <span className={bold ? "text-gray-900" : "text-gray-700"}>{value}</span>
    </div>
  )
}

export function ValuationForm({
  caseId,
  caseNumber,
  siteContext,
  initialInputs,
  initialResults,
}: Props) {
  const counter = useRef(100)

  const [form, setForm] = useState<FormState>({
    land_circle_rate: toStr(initialInputs?.land_circle_rate),
    circle_rate_ref: initialInputs?.circle_rate_ref ?? "",
    adopted_land_rate: toStr(initialInputs?.adopted_land_rate),
    market_rate_basis: initialInputs?.market_rate_basis ?? "",
    construction_circle_rate: toStr(initialInputs?.construction_circle_rate),
    construction_class: initialInputs?.construction_class ?? "",
    gf_construction_rate: toStr(initialInputs?.gf_construction_rate),
    ff_construction_rate: toStr(initialInputs?.ff_construction_rate),
    boundary_wall_value: toStr(initialInputs?.boundary_wall_value),
    depreciation_override: toStr(initialInputs?.depreciation_override),
  })

  const [extraItems, setExtraItems] = useState<LineItem[]>(
    () => parseItems(initialInputs?.extra_items)
  )
  const [amenities, setAmenities] = useState<LineItem[]>(
    () => parseItems(initialInputs?.amenities)
  )
  const [miscellaneous, setMiscellaneous] = useState<LineItem[]>(
    () => parseItems(initialInputs?.miscellaneous)
  )

  const [comparableFound, setComparableFound] = useState<boolean>(
    initialInputs?.comparable_found ?? false
  )
  const [results, setResults] = useState<ResultsDisplay | null>(initialResults)
  const [calculating, setCalculating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function set(key: keyof FormState, val: string) {
    setForm((f) => ({ ...f, [key]: val }))
  }

  function parseNum(s: string): number | null {
    const n = parseFloat(s)
    return isNaN(n) ? null : n
  }

  async function handleCalculate() {
    setCalculating(true)
    setError(null)
    try {
      const body = {
        land_circle_rate: parseNum(form.land_circle_rate),
        circle_rate_ref: form.circle_rate_ref || null,
        adopted_land_rate: parseNum(form.adopted_land_rate),
        market_rate_basis: form.market_rate_basis || null,
        construction_circle_rate: parseNum(form.construction_circle_rate),
        construction_class: form.construction_class || null,
        gf_construction_rate: parseNum(form.gf_construction_rate),
        ff_construction_rate: parseNum(form.ff_construction_rate),
        boundary_wall_value: parseNum(form.boundary_wall_value),
        depreciation_override: parseNum(form.depreciation_override),
        comparable_found: comparableFound,
        extra_items: extraItems.map((i) => ({
          description: i.description,
          value: parseFloat(i.value) || 0,
        })),
        amenities: amenities.map((i) => ({
          description: i.description,
          value: parseFloat(i.value) || 0,
        })),
        miscellaneous: miscellaneous.map((i) => ({
          description: i.description,
          value: parseFloat(i.value) || 0,
        })),
      }

      const res = await fetch(`/api/cases/${caseId}/valuation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError((data as { error?: string }).error ?? "Calculation failed.")
        return
      }

      const data = await res.json() as { results: ResultsDisplay }
      setResults(data.results)
    } catch {
      setError("An unexpected error occurred.")
    } finally {
      setCalculating(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Valuation Inputs</h1>
          <p className="text-xs text-gray-500 mt-0.5 font-mono">{caseNumber}</p>
        </div>
        <button
          onClick={handleCalculate}
          disabled={calculating}
          className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          {calculating ? "Calculating…" : "Calculate"}
        </button>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Context summary */}
      <div className="rounded-lg border bg-blue-50 p-4 text-xs text-blue-800 grid grid-cols-2 gap-x-6 gap-y-1">
        <p><span className="font-medium">Area:</span> {siteContext.area_sqmt ?? "—"} Sq. Mt.</p>
        <p><span className="font-medium">GF Plinth:</span> {siteContext.gf_plinth_sqmt ?? "—"} Sq. Mt.</p>
        <p><span className="font-medium">FF Plinth:</span> {siteContext.ff_plinth_sqmt ?? "—"} Sq. Mt.</p>
        <p><span className="font-medium">Year Built:</span> {siteContext.year_built ?? "—"}</p>
        <p><span className="font-medium">Future Life:</span> {siteContext.future_life_yrs ?? "—"} years</p>
      </div>

      {/* Card 1 — Land Valuation */}
      <div className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Land Valuation</h2>
        <div className="space-y-4">
          {numInput("Land circle rate per Sq. Mt.", form.land_circle_rate, (v) => set("land_circle_rate", v), "₹/Sq.Mt.")}
          {textInput("Circle rate reference", form.circle_rate_ref, (v) => set("circle_rate_ref", v))}
          {numInput("Adopted market land rate per Sq. Mt.", form.adopted_land_rate, (v) => set("adopted_land_rate", v), "₹/Sq.Mt.")}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Market rate basis / comparable reference</label>
            <textarea
              rows={3}
              value={form.market_rate_basis}
              onChange={(e) => set("market_rate_basis", e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent resize-none"
            />
          </div>
        </div>
      </div>

      {/* Card 2 — Construction Rates */}
      <div className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Construction Rates</h2>
        <div className="space-y-4">
          {numInput("Construction circle rate per Sq. Mt.", form.construction_circle_rate, (v) => set("construction_circle_rate", v), "₹/Sq.Mt.")}
          {textInput("Construction class", form.construction_class, (v) => set("construction_class", v))}
          {numInput("Ground floor construction rate per Sq. Mt.", form.gf_construction_rate, (v) => set("gf_construction_rate", v), "₹/Sq.Mt.")}
          {numInput("First floor construction rate per Sq. Mt.", form.ff_construction_rate, (v) => set("ff_construction_rate", v), "₹/Sq.Mt.")}
          {numInput("Boundary wall value", form.boundary_wall_value, (v) => set("boundary_wall_value", v), "₹")}
          {numInput("Depreciation override (%)", form.depreciation_override, (v) => set("depreciation_override", v), "blank = none applied")}
          <label className="flex items-center gap-2 text-xs font-medium text-gray-600 mt-1">
            <input type="checkbox" checked={comparableFound} onChange={(e) => setComparableFound(e.target.checked)} className="h-4 w-4" />
            Comparable sale found (drives report marketability section)
          </label>
        </div>
      </div>

      {/* Cards 3–5 — Dynamic lists */}
      <DynamicList title="Extra Items" items={extraItems} setItems={setExtraItems} counter={counter} />
      <DynamicList title="Amenities" items={amenities} setItems={setAmenities} counter={counter} />
      <DynamicList title="Miscellaneous" items={miscellaneous} setItems={setMiscellaneous} counter={counter} />

      {/* Card 6 — Results */}
      <div className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Results</h2>

        {results ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Circle Rate Method</p>
              <ResultRow label="Land Value (Circle Rate)" value={fmtINR(results.circle_land_value)} />
              <ResultRow label="Building Value (Circle Rate)" value={fmtINR(results.circle_building_value)} />
              <ResultRow label="Boundary / Extra (Circle)" value={fmtINR(results.circle_boundary_value)} />
              <ResultRow label="Guideline Value" value={fmtINR(results.guideline_value)} bold />
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 mt-4">Market Rate Method</p>
              <ResultRow label="Land Value (Market Rate)" value={fmtINR(results.market_land_value)} />
              <ResultRow label="GF Building (after depreciation)" value={fmtINR(results.gf_net)} />
              {(results.ff_net ?? 0) > 0 && (
                <ResultRow label="FF Building (after depreciation)" value={fmtINR(results.ff_net)} />
              )}
              {results.extra_items_total != null && (
                <ResultRow label="Extra Items" value={fmtINR(results.extra_items_total)} />
              )}
              {results.amenities_total != null && (
                <ResultRow label="Amenities" value={fmtINR(results.amenities_total)} />
              )}
              {results.miscellaneous_total != null && (
                <ResultRow label="Miscellaneous" value={fmtINR(results.miscellaneous_total)} />
              )}
              <ResultRow label="Total Market Value" value={fmtINR(results.total_market_value)} bold />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-lg bg-gray-900 text-white p-4 text-center">
                <p className="text-xs opacity-70 mb-1">Fair Market Value</p>
                <p className="text-base font-bold">{fmtINR(results.fair_market_value)}</p>
              </div>
              <div className="rounded-lg bg-gray-700 text-white p-4 text-center">
                <p className="text-xs opacity-70 mb-1">Realisable (90%)</p>
                <p className="text-base font-bold">{fmtINR(results.realisable_value)}</p>
              </div>
              <div className="rounded-lg bg-gray-500 text-white p-4 text-center">
                <p className="text-xs opacity-70 mb-1">Distress (75%)</p>
                <p className="text-base font-bold">{fmtINR(results.distress_value)}</p>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-400">
            Enter inputs above and click <strong>Calculate</strong> to see results.
          </p>
        )}
      </div>

      <div className="pb-8 flex justify-end">
        <button
          onClick={handleCalculate}
          disabled={calculating}
          className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          {calculating ? "Calculating…" : "Calculate"}
        </button>
      </div>
    </div>
  )
}
