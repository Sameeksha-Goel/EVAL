"use client"

import { useState, useRef } from "react"
import { FIRM_ACRE_SQMT } from "@/lib/valuation/acre"

interface LineItem {
  id: number
  description: string
  value: string
}

interface FormState {
  land_circle_rate: string
  circle_rate_ref: string
  circle_rate_locality: string
  tin_shed_circle_rate: string
  adopted_land_rate: string
  market_rate_basis: string
  construction_circle_rate: string
  construction_class: string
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

/** Report map/area details (all strings as typed). Saved on the Case. */
export interface MapDetails {
  map_plot_area_sqmt: string
  road_widening_sqmt: string
  approved_map_no: string
  approved_map_date: string
  compounded_map_no: string
  compounded_map_date: string
  map_authority: string
  date_valuation: string
  owner_mobile: string
}

/** One khasra row of the report's Section II item 8 table. Area entered in acres. */
export interface ParcelRow {
  deedNo: string
  owner: string
  khasraNo: string
  acres: string
}
type ParcelFormRow = ParcelRow & { id: number }

interface InitialInputs {
  land_circle_rate: number | null
  circle_rate_ref: string | null
  circle_rate_locality: string | null
  tin_shed_circle_rate: number | null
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

export interface FloorRow {
  floorLabel: string
  plinthAreaSqmt: number | null
  replacementRate: number | null
  depreciationPct: number | null
  ageYears: number | null
}

interface FloorFormRow {
  id: number
  floorLabel: string
  plinthAreaSqmt: string
  replacementRate: string
  depreciationPct: string
  ageYears: string
}

export interface DetailResults {
  effective_land_circle_rate: number
  construction_area: number
  floors: {
    floorLabel: string
    plinthAreaSqmt: number
    replacementRate: number
    replacement: number
    depreciationPct: number
    netValue: number
    suggestedDepreciationPct: number | null
  }[]
}

interface Props {
  caseId: string
  caseNumber: string
  siteContext: SiteContext
  initialInputs: InitialInputs | null
  initialResults: ResultsDisplay | null
  initialDetail: DetailResults | null
  initialMap: MapDetails
  initialParcels: ParcelRow[]
  initialNetPlotArea: number | null
  initialFloors: FloorRow[]
  floorsArePrefilled: boolean
  percentages: { realisable: number; distress: number }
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
  counterRef,
}: {
  title: string
  items: LineItem[]
  setItems: (items: LineItem[]) => void
  counterRef: React.MutableRefObject<number>
}) {
  function add() {
    counterRef.current += 1
    setItems([...items, { id: counterRef.current, description: "", value: "" }])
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

const FLOOR_LABELS = ["Basement", "G.F.", "F.F.", "S.F.", "T.F.", "Terrace / Mumty"]

function ParcelsEditor({
  rows,
  setRows,
  counterRef,
}: {
  rows: ParcelFormRow[]
  setRows: (rows: ParcelFormRow[]) => void
  counterRef: React.MutableRefObject<number>
}) {
  const cell =
    "w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
  const sqmt = (acres: string) => {
    const a = parseFloat(acres)
    return Number.isNaN(a) ? "—" : (Math.round(a * FIRM_ACRE_SQMT * 10000) / 10000).toLocaleString("en-IN", { maximumFractionDigits: 4 })
  }
  const totalAcres = rows.reduce((s, r) => s + (parseFloat(r.acres) || 0), 0)
  function update(id: number, field: keyof ParcelRow, val: string) {
    setRows(rows.map((r) => (r.id === id ? { ...r, [field]: val } : r)))
  }
  function add() {
    counterRef.current += 1
    const last = rows[rows.length - 1]
    // New row usually belongs to the same deed/owner as the one above.
    setRows([...rows, { id: counterRef.current, deedNo: last?.deedNo ?? "", owner: last?.owner ?? "", khasraNo: "", acres: "" }])
  }

  return (
    <div className="rounded-lg border bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-gray-900 mb-1">Land Parcels (Khasra)</h2>
      <p className="text-xs text-gray-500 mb-3">
        One row per khasra. Rows with the same deed no. are grouped in the report. Sq. Mt. = acres × {FIRM_ACRE_SQMT}.
      </p>
      <div className="grid grid-cols-[0.8fr_1.4fr_0.9fr_0.7fr_0.9fr_auto] gap-2 text-xs font-medium text-gray-600 mb-1">
        <span>Sale deed no.</span>
        <span>Owner</span>
        <span>Khasra no.</span>
        <span>Acres</span>
        <span>Sq. Mt.</span>
        <span />
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[0.8fr_1.4fr_0.9fr_0.7fr_0.9fr_auto] gap-2 items-center">
            <input value={r.deedNo} onChange={(e) => update(r.id, "deedNo", e.target.value)} className={cell} />
            <input value={r.owner} onChange={(e) => update(r.id, "owner", e.target.value)} className={cell} />
            <input value={r.khasraNo} onChange={(e) => update(r.id, "khasraNo", e.target.value)} className={cell} />
            <input type="number" value={r.acres} onChange={(e) => update(r.id, "acres", e.target.value)} className={cell} />
            <span className="text-sm text-gray-700">{sqmt(r.acres)}</span>
            <button type="button" onClick={() => setRows(rows.filter((x) => x.id !== r.id))} className="text-xs text-red-500 hover:text-red-700 px-1 py-1">
              ✕
            </button>
          </div>
        ))}
        {rows.length === 0 && <p className="text-xs text-gray-400">No parcels — the report&apos;s khasra table stays empty.</p>}
        {rows.length > 0 && (
          <p className="text-xs text-gray-600">
            Total: {Math.round(totalAcres * 10000) / 10000} acres = {sqmt(String(totalAcres))} Sq. Mt. (as per deeds)
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={add}
        className="mt-3 text-xs font-medium text-gray-700 border border-gray-300 rounded-md px-3 py-1.5 hover:bg-gray-50 transition-colors"
      >
        + Add khasra
      </button>
    </div>
  )
}

function FloorsEditor({
  rows,
  setRows,
  counterRef,
  prefilled,
}: {
  rows: FloorFormRow[]
  setRows: (rows: FloorFormRow[]) => void
  counterRef: React.MutableRefObject<number>
  prefilled: boolean
}) {
  const cell =
    "w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
  function update(id: number, field: keyof Omit<FloorFormRow, "id">, val: string) {
    setRows(rows.map((r) => (r.id === id ? { ...r, [field]: val } : r)))
  }
  function add() {
    counterRef.current += 1
    const used = new Set(rows.map((r) => r.floorLabel))
    const next = FLOOR_LABELS.find((l) => !used.has(l)) ?? ""
    const last = rows[rows.length - 1]
    setRows([
      ...rows,
      {
        id: counterRef.current,
        floorLabel: next,
        plinthAreaSqmt: "",
        replacementRate: last?.replacementRate ?? "",
        depreciationPct: last?.depreciationPct ?? "0",
        ageYears: last?.ageYears ?? "",
      },
    ])
  }

  return (
    <div className="rounded-lg border bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-gray-900 mb-1">Building Floors</h2>
      <p className="text-xs text-gray-500 mb-3">
        One row per floor. Plinth area × replacement rate, less depreciation. Depreciation is the valuer&apos;s figure (0 = Nil).
      </p>
      {prefilled && (
        <p className="text-xs rounded-md bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 mb-3">
          Pre-filled from the site visit (G.F./F.F. plinth) and the earlier G.F./F.F. rates. Review, add any missing floor (e.g. terrace), then Calculate to save.
        </p>
      )}
      <datalist id="floor-labels">
        {FLOOR_LABELS.map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>
      <div className="grid grid-cols-[1.2fr_1fr_1fr_0.8fr_0.7fr_auto] gap-2 text-xs font-medium text-gray-600 mb-1">
        <span>Floor</span>
        <span>Plinth (Sq.Mt.)</span>
        <span>Rate (₹/Sq.Mt.)</span>
        <span>Depr. %</span>
        <span>Age (yrs)</span>
        <span />
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[1.2fr_1fr_1fr_0.8fr_0.7fr_auto] gap-2 items-center">
            <input list="floor-labels" value={r.floorLabel} onChange={(e) => update(r.id, "floorLabel", e.target.value)} className={cell} />
            <input type="number" value={r.plinthAreaSqmt} onChange={(e) => update(r.id, "plinthAreaSqmt", e.target.value)} className={cell} />
            <input type="number" value={r.replacementRate} onChange={(e) => update(r.id, "replacementRate", e.target.value)} className={cell} />
            <input type="number" value={r.depreciationPct} onChange={(e) => update(r.id, "depreciationPct", e.target.value)} className={cell} />
            <input type="number" value={r.ageYears} onChange={(e) => update(r.id, "ageYears", e.target.value)} className={cell} />
            <button type="button" onClick={() => setRows(rows.filter((x) => x.id !== r.id))} className="text-xs text-red-500 hover:text-red-700 px-1 py-1">
              ✕
            </button>
          </div>
        ))}
        {rows.length === 0 && <p className="text-xs text-gray-400">No floors — land only (vacant plot).</p>}
      </div>
      <button
        type="button"
        onClick={add}
        className="mt-3 text-xs font-medium text-gray-700 border border-gray-300 rounded-md px-3 py-1.5 hover:bg-gray-50 transition-colors"
      >
        + Add Floor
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
  initialDetail,
  initialMap,
  initialParcels,
  initialNetPlotArea,
  initialFloors,
  floorsArePrefilled,
  percentages,
}: Props) {
  const counter = useRef(100)
  const [netPlotArea, setNetPlotArea] = useState<string>(toStr(initialNetPlotArea))
  const [map, setMap] = useState<MapDetails>(initialMap)
  const [parcelRows, setParcelRows] = useState<ParcelFormRow[]>(() => initialParcels.map((p, i) => ({ ...p, id: i })))
  const setMapField = (k: keyof MapDetails) => (v: string) => setMap((m) => ({ ...m, [k]: v }))
  // With a map area, net = map area - road widening (server recomputes exactly).
  const mapAreaNum = parseFloat(map.map_plot_area_sqmt)
  const derivedNet = Number.isNaN(mapAreaNum)
    ? null
    : Math.round((mapAreaNum - (parseFloat(map.road_widening_sqmt) || 0)) * 10000) / 10000
  const [floorRows, setFloorRows] = useState<FloorFormRow[]>(() =>
    initialFloors.map((f, i) => ({
      id: i,
      floorLabel: f.floorLabel,
      plinthAreaSqmt: toStr(f.plinthAreaSqmt),
      replacementRate: toStr(f.replacementRate),
      depreciationPct: toStr(f.depreciationPct),
      ageYears: toStr(f.ageYears),
    }))
  )
  const [floorsPrefilled, setFloorsPrefilled] = useState(floorsArePrefilled)
  const [detail, setDetail] = useState<DetailResults | null>(initialDetail)

  const [form, setForm] = useState<FormState>({
    land_circle_rate: toStr(initialInputs?.land_circle_rate),
    circle_rate_ref: initialInputs?.circle_rate_ref ?? "",
    circle_rate_locality: initialInputs?.circle_rate_locality ?? "",
    tin_shed_circle_rate: toStr(initialInputs?.tin_shed_circle_rate),
    adopted_land_rate: toStr(initialInputs?.adopted_land_rate),
    market_rate_basis: initialInputs?.market_rate_basis ?? "",
    construction_circle_rate: toStr(initialInputs?.construction_circle_rate),
    construction_class: initialInputs?.construction_class ?? "",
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
        circle_rate_locality: form.circle_rate_locality,
        tin_shed_circle_rate: parseNum(form.tin_shed_circle_rate),
        ...map,
        parcels: parcelRows.map(({ deedNo, owner, khasraNo, acres }) => ({ deedNo, owner, khasraNo, acres: parseNum(acres) })),
        adopted_land_rate: parseNum(form.adopted_land_rate),
        market_rate_basis: form.market_rate_basis || null,
        construction_circle_rate: parseNum(form.construction_circle_rate),
        construction_class: form.construction_class || null,
        // Legacy columns, still read by the HTML report; derived from the floor rows.
        gf_construction_rate: parseNum(floorRows.find((f) => f.floorLabel === "G.F.")?.replacementRate ?? ""),
        ff_construction_rate: parseNum(floorRows.find((f) => f.floorLabel === "F.F.")?.replacementRate ?? ""),
        net_plot_area_sqmt: derivedNet ?? parseNum(netPlotArea),
        floors: floorRows.map((f) => ({
          floorLabel: f.floorLabel,
          plinthAreaSqmt: parseNum(f.plinthAreaSqmt),
          replacementRate: parseNum(f.replacementRate),
          depreciationPct: parseNum(f.depreciationPct) ?? 0,
          ageYears: parseNum(f.ageYears),
        })),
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

      const data = await res.json() as { results: ResultsDisplay; detail: DetailResults }
      setResults(data.results)
      setDetail(data.detail)
      setFloorsPrefilled(false)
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

      {/* Card 0 — Plot area & map details (report items II.8-10, III.2-3, IV.17) */}
      <div className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-900 mb-1">Plot Area, Map &amp; Report Details</h2>
        <p className="text-xs text-gray-500 mb-4">Prefilled from the map extraction where available. Check against the drawing.</p>
        <div className="grid grid-cols-2 gap-4">
          {numInput("Plot area as per map (Sq. Mt.)", map.map_plot_area_sqmt, setMapField("map_plot_area_sqmt"), "before road widening")}
          {numInput("Area left for road widening (Sq. Mt.)", map.road_widening_sqmt, setMapField("road_widening_sqmt"), "blank = Nil")}
          {textInput("Approved map no.", map.approved_map_no, setMapField("approved_map_no"))}
          {textInput("Approved map date", map.approved_map_date, setMapField("approved_map_date"))}
          {textInput("Compounded map no.", map.compounded_map_no, setMapField("compounded_map_no"))}
          {textInput("Compounded map date", map.compounded_map_date, setMapField("compounded_map_date"))}
          {textInput("Map issuing authority", map.map_authority, setMapField("map_authority"))}
          {textInput("Owner mobile no(s).", map.owner_mobile, setMapField("owner_mobile"))}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Date of valuation</label>
            <input
              type="date"
              value={map.date_valuation}
              onChange={(e) => setMapField("date_valuation")(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
            />
          </div>
        </div>
      </div>

      <ParcelsEditor rows={parcelRows} setRows={setParcelRows} counterRef={counter} />

      {/* Card 1 — Land Valuation */}
      <div className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Land Valuation</h2>
        <div className="space-y-4">
          {derivedNet != null ? (
            <p className="text-sm text-gray-700">
              <span className="text-xs font-medium text-gray-600">Net plot area: </span>
              {derivedNet} Sq. Mt. <span className="text-xs text-gray-400">(map area − road widening)</span>
            </p>
          ) : (
            numInput("Net plot area (Sq. Mt.)", netPlotArea, setNetPlotArea, "or enter the map area above — used for land value")
          )}
          {derivedNet == null && netPlotArea === "" && (
            <p className="text-xs text-red-600 -mt-2">Required: without it the land value is zero.</p>
          )}
          {numInput("Land circle rate per Sq. Mt.", form.land_circle_rate, (v) => set("land_circle_rate", v), "₹/Sq.Mt.")}
          {textInput("Circle rate row label (locality / road, printed in report)", form.circle_rate_locality, (v) => set("circle_rate_locality", v))}
          {textInput("Circle rate reference note (internal, not printed)", form.circle_rate_ref, (v) => set("circle_rate_ref", v))}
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
          {numInput("Tin-shed construction circle rate (optional)", form.tin_shed_circle_rate, (v) => set("tin_shed_circle_rate", v), "base ₹/Sq.Mt.; report prints it × the construction multiplier")}
          {numInput("Boundary wall value", form.boundary_wall_value, (v) => set("boundary_wall_value", v), "₹")}
          {numInput("Depreciation override (%)", form.depreciation_override, (v) => set("depreciation_override", v), "applies to every floor; blank = use each floor's %")}
          <label className="flex items-center gap-2 text-xs font-medium text-gray-600 mt-1">
            <input type="checkbox" checked={comparableFound} onChange={(e) => setComparableFound(e.target.checked)} className="h-4 w-4" />
            Comparable sale found (drives report marketability section)
          </label>
        </div>
      </div>

      <FloorsEditor rows={floorRows} setRows={setFloorRows} counterRef={counter} prefilled={floorsPrefilled} />

      {/* Cards 3–5 — Dynamic lists */}
      <DynamicList title="Extra Items" items={extraItems} setItems={setExtraItems} counterRef={counter} />
      <DynamicList title="Amenities" items={amenities} setItems={setAmenities} counterRef={counter} />
      <DynamicList title="Miscellaneous" items={miscellaneous} setItems={setMiscellaneous} counterRef={counter} />

      {/* Card 6 — Results */}
      <div className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Results</h2>

        {results ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Circle Rate Method</p>
              {detail && (
                <ResultRow label="Applied land circle rate" value={`${fmtINR(detail.effective_land_circle_rate)} / Sq.Mt.`} />
              )}
              <ResultRow label="Land Value (Circle Rate)" value={fmtINR(results.circle_land_value)} />
              <ResultRow label="Building Value (Circle Rate)" value={fmtINR(results.circle_building_value)} />
              <ResultRow label="Boundary / Extra (Circle)" value={fmtINR(results.circle_boundary_value)} />
              <ResultRow label="Guideline Value" value={fmtINR(results.guideline_value)} bold />
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 mt-4">Market Rate Method</p>
              <ResultRow label="Land Value (Market Rate)" value={fmtINR(results.market_land_value)} />
              {detail ? (
                detail.floors.map((f) => (
                  <ResultRow
                    key={f.floorLabel}
                    label={`${f.floorLabel}: ${f.plinthAreaSqmt} × ${fmtINR(f.replacementRate)} − ${f.depreciationPct}%${
                      f.suggestedDepreciationPct != null ? ` (age-based suggestion ${f.suggestedDepreciationPct.toFixed(1)}%)` : ""
                    }`}
                    value={fmtINR(f.netValue)}
                  />
                ))
              ) : (
                <>
                  <ResultRow label="GF Building (after depreciation)" value={fmtINR(results.gf_net)} />
                  {(results.ff_net ?? 0) > 0 && (
                    <ResultRow label="FF Building (after depreciation)" value={fmtINR(results.ff_net)} />
                  )}
                </>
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
                <p className="text-xs opacity-70 mb-1">Realisable ({percentages.realisable}%)</p>
                <p className="text-base font-bold">{fmtINR(results.realisable_value)}</p>
              </div>
              <div className="rounded-lg bg-gray-500 text-white p-4 text-center">
                <p className="text-xs opacity-70 mb-1">Distress ({percentages.distress}%)</p>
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
