"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Textarea } from "@/components/ui/textarea"

const CONDITION_OPTIONS = ["Poor", "Fair", "Good", "Very Good", "Excellent"]
const BASE_PHOTO_CATEGORIES = [
  { value: "owner_selfie", label: "Owner Selfie" },
  { value: "front_view", label: "Front View" },
  { value: "side_view", label: "Side View" },
  { value: "rear_view", label: "Rear View" },
  { value: "road_view", label: "Road View" },
  { value: "gps_photo", label: "GPS Photo" },
  { value: "interior", label: "Interior" },
  { value: "boundary_wall", label: "Boundary Wall" },
  { value: "compound", label: "Compound" },
  { value: "neighbours", label: "Neighbours" },
  { value: "other", label: "Other" },
]

// Workplace categories only surfaced for industrial cases.
const INDUSTRIAL_PHOTO_CATEGORIES = [
  { value: "factory", label: "Factory" },
  { value: "showroom", label: "Showroom" },
  { value: "admin_office", label: "Admin Office" },
  { value: "office", label: "Office" },
  { value: "staff_office", label: "Staff Office" },
]

const ALL_PHOTO_CATEGORIES = [...BASE_PHOTO_CATEGORIES, ...INDUSTRIAL_PHOTO_CATEGORIES]

interface Photo {
  id: string
  view_url: string
  category: string | null
  caption: string | null
}

interface SiteVisitData {
  id: string
  status: string
  scheduled_date: string | null
  visited_at: string | null
  gps_lat: number | null
  gps_lng: number | null
  gps_accuracy_m: number | null
  locality_type: string | null
  surrounding_use: string | null
  flooding_risk: boolean | null
  civic_distance_km: number | null
  land_level: string | null
  plot_shape: string | null
  road_available: boolean | null
  road_type: string | null
  road_width_over20ft: boolean | null
  is_landlocked: boolean | null
  water_available: boolean | null
  sewerage_available: boolean | null
  power_available: boolean | null
  is_corner_plot: boolean | null
  occupancy_status: string | null
  boundary_north: string | null
  boundary_south: string | null
  boundary_east: string | null
  boundary_west: string | null
  dim_north_m: number | null
  dim_south_m: number | null
  dim_east_m: number | null
  dim_west_m: number | null
  dimensions_match: boolean | null
  building_type: string | null
  construction_type: string | null
  year_built: number | null
  floors_count: number | null
  gf_height_m: number | null
  ff_height_m: number | null
  gf_plinth_sqmt: number | null
  ff_plinth_sqmt: number | null
  condition_exterior: string | null
  condition_interior: string | null
  future_life_yrs: number | null
  wiring_type: string | null
  fittings_class: string | null
  construction_spec_floorwise: string | null
  electrical_installation: string | null
  plumbing_installation: string | null
  wc_count: number | null
  washbasin_count: number | null
  water_pump: boolean | null
  faces_main_road: boolean | null
  faces_colony_road: boolean | null
  park_adjacent: boolean | null
  air_conditioning: boolean | null
  air_conditioning_note: string | null
  fire_fighting: boolean | null
  fire_fighting_note: string | null
  rain_water_harvesting: boolean | null
  rain_water_note: string | null
  field_notes: string | null
}

type FormState = Record<string, string>

function toFormState(data: SiteVisitData): FormState {
  const fmt = (v: unknown): string => {
    if (v === null || v === undefined) return ""
    if (typeof v === "boolean") return v ? "true" : "false"
    if (v instanceof Date) return (v as Date).toISOString().slice(0, 10)
    if (typeof v === "string") {
      // ISO datetime → date only
      if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return v.slice(0, 10)
      return v
    }
    return String(v)
  }

  return Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, fmt(v)])
  )
}

interface Props {
  visit: SiteVisitData
  caseId: string
  propertyNature: string | null
}

export function SiteVisitForm({ visit, caseId, propertyNature }: Props) {
  const photoCategories =
    propertyNature === "industrial"
      ? [...BASE_PHOTO_CATEGORIES, ...INDUSTRIAL_PHOTO_CATEGORIES]
      : BASE_PHOTO_CATEGORIES
  const [form, setForm] = useState<FormState>(toFormState(visit))
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle")
  const [photos, setPhotos] = useState<Photo[]>([])
  const [photoCategory, setPhotoCategory] = useState("front_view")
  const [photoCaption, setPhotoCaption] = useState("")
  const [photoFiles, setPhotoFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null)
  const [isDraggingPhotos, setIsDraggingPhotos] = useState(false)
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null)
  const [completing, setCompleting] = useState(false)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const formRef = useRef(form)
  formRef.current = form

  const fetchPhotos = useCallback(async () => {
    const res = await fetch(`/api/site-visits/${visit.id}/photos`)
    if (res.ok) setPhotos(await res.json())
  }, [visit.id])

  useEffect(() => {
    fetchPhotos()
  }, [fetchPhotos])

  function set(key: string, value: string) {
    const next = { ...formRef.current, [key]: value }
    setForm(next)
    scheduleAutoSave()
  }

  function scheduleAutoSave() {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setSaveStatus("saving")
    debounceRef.current = setTimeout(async () => {
      await saveForm(formRef.current)
    }, 1000)
  }

  async function saveForm(data: FormState) {
    await fetch(`/api/site-visits/${visit.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
    setSaveStatus("saved")
    setTimeout(() => setSaveStatus("idle"), 2000)
  }

  async function handleSaveNow() {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setSaveStatus("saving")
    await saveForm(formRef.current)
  }

  async function handleComplete() {
    setCompleting(true)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    await fetch(`/api/site-visits/${visit.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...formRef.current, status: "completed" }),
    })
    setForm((prev) => ({ ...prev, status: "completed" }))
    setSaveStatus("saved")
    setCompleting(false)
    setTimeout(() => setSaveStatus("idle"), 2000)
  }

  function captureGps() {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          gps_lat: String(pos.coords.latitude),
          gps_lng: String(pos.coords.longitude),
          gps_accuracy_m: String(Math.round(pos.coords.accuracy)),
        }))
        scheduleAutoSave()
      },
      (err) => console.error("GPS error:", err)
    )
  }

  function addPhotoFiles(incoming: File[]) {
    const images = incoming.filter((f) => f.type.startsWith("image/"))
    setPhotoFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}_${f.size}`))
      const deduped = images.filter((f) => !seen.has(`${f.name}_${f.size}`))
      return [...prev, ...deduped]
    })
  }

  function handlePhotoDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setIsDraggingPhotos(false)
    addPhotoFiles(Array.from(e.dataTransfer.files ?? []))
  }

  async function uploadOnePhoto(file: File) {
    const res = await fetch(`/api/site-visits/${visit.id}/photos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        category: photoCategory,
        caption: photoCaption,
      }),
    })
    if (!res.ok) return
    const { uploadUrl } = await res.json()
    await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    })
  }

  async function handlePhotoUpload() {
    if (photoFiles.length === 0) return
    setUploading(true)
    setUploadProgress({ done: 0, total: photoFiles.length })
    try {
      for (let i = 0; i < photoFiles.length; i++) {
        await uploadOnePhoto(photoFiles[i])
        setUploadProgress({ done: i + 1, total: photoFiles.length })
      }
      setPhotoFiles([])
      setPhotoCaption("")
      await fetchPhotos()
    } finally {
      setUploading(false)
      setUploadProgress(null)
    }
  }

  async function handleDeletePhoto(photoId: string) {
    setDeletingPhotoId(photoId)
    await fetch(`/api/site-photos/${photoId}`, { method: "DELETE" })
    setPhotos((prev) => prev.filter((p) => p.id !== photoId))
    setDeletingPhotoId(null)
  }

  const isCompleted = form.status === "completed"

  // Form field helpers
  function textInput(key: string, placeholder?: string) {
    return (
      <input
        type="text"
        value={form[key] ?? ""}
        onChange={(e) => set(key, e.target.value)}
        placeholder={placeholder}
        className="w-full rounded border border-gray-200 px-3 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
      />
    )
  }

  function numInput(key: string, placeholder?: string) {
    return (
      <input
        type="number"
        value={form[key] ?? ""}
        onChange={(e) => set(key, e.target.value)}
        placeholder={placeholder}
        className="w-full rounded border border-gray-200 px-3 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
      />
    )
  }

  function dateInput(key: string) {
    return (
      <input
        type="date"
        value={form[key] ?? ""}
        onChange={(e) => set(key, e.target.value)}
        className="w-full rounded border border-gray-200 px-3 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
      />
    )
  }

  function selectInput(key: string, options: { value: string; label: string }[], placeholder = "Select…") {
    return (
      <select
        value={form[key] ?? ""}
        onChange={(e) => set(key, e.target.value)}
        className="w-full rounded border border-gray-200 px-3 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none bg-white"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    )
  }

  function yesNo(key: string) {
    return (
      <div className="flex gap-3">
        {[
          { value: "true", label: "Yes" },
          { value: "false", label: "No" },
        ].map((opt) => (
          <label key={opt.value} className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="radio"
              name={key}
              value={opt.value}
              checked={form[key] === opt.value}
              onChange={() => set(key, opt.value)}
              className="h-3.5 w-3.5"
            />
            <span className="text-sm text-gray-700">{opt.label}</span>
          </label>
        ))}
      </div>
    )
  }

  function row(label: string, input: React.ReactNode) {
    return (
      <div className="grid grid-cols-2 gap-x-6 items-start py-2 border-b last:border-b-0">
        <label className="text-xs text-gray-500 uppercase tracking-wide font-medium pt-2">{label}</label>
        <div>{input}</div>
      </div>
    )
  }

  function card(title: string, children: React.ReactNode) {
    return (
      <div className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">{title}</h2>
        {children}
      </div>
    )
  }

  return (
    <div className="max-w-3xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <a href={`/cases/${caseId}`} className="text-sm text-gray-500 hover:text-gray-700">
            ← Back to Case
          </a>
          <span className="text-gray-300">|</span>
          <h1 className="text-lg font-bold text-gray-900">Site Visit</h1>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
              isCompleted
                ? "bg-green-100 text-green-700"
                : "bg-yellow-100 text-yellow-700"
            }`}
          >
            {isCompleted ? "Completed" : "Pending"}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {saveStatus === "saving" && (
            <span className="text-xs text-gray-400">Saving...</span>
          )}
          {saveStatus === "saved" && (
            <span className="text-xs text-green-600">Saved</span>
          )}
          <button
            onClick={handleSaveNow}
            disabled={saveStatus === "saving"}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-40"
          >
            Save Progress
          </button>
          {!isCompleted && (
            <button
              onClick={handleComplete}
              disabled={completing}
              className="rounded-md bg-green-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-800 transition-colors disabled:opacity-40"
            >
              {completing ? "Completing..." : "Mark Complete"}
            </button>
          )}
        </div>
      </div>

      {/* Section A — Visit Info */}
      {card("A — Visit Info", (
        <div>
          {row("Scheduled Date", dateInput("scheduled_date"))}
          {row("Visited Date", dateInput("visited_at"))}
          {row("GPS Latitude", numInput("gps_lat", "e.g. 28.7041"))}
          {row("GPS Longitude", numInput("gps_lng", "e.g. 77.1025"))}
          {row("GPS Accuracy (m)",
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={form.gps_accuracy_m ?? ""}
                readOnly
                placeholder="—"
                className="w-full rounded border border-gray-200 px-3 py-1.5 text-sm text-gray-500 bg-gray-50"
              />
              <button
                type="button"
                onClick={captureGps}
                className="shrink-0 rounded border border-blue-300 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors"
              >
                Capture GPS
              </button>
            </div>
          )}
        </div>
      ))}

      {/* Section B — Site Characteristics */}
      {card("B — Site Characteristics", (
        <div>
          {row("Locality Type", selectInput("locality_type", [
            { value: "Urban", label: "Urban" },
            { value: "Semi-Urban", label: "Semi-Urban" },
            { value: "Rural", label: "Rural" },
          ]))}
          {row("Surrounding Land Use", selectInput("surrounding_use", [
            { value: "Residential", label: "Residential" },
            { value: "Commercial", label: "Commercial" },
            { value: "Industrial", label: "Industrial" },
            { value: "Mixed", label: "Mixed" },
            { value: "Agricultural", label: "Agricultural" },
          ]))}
          {row("Flooding Risk", yesNo("flooding_risk"))}
          {row("Civic Amenities Distance (km)", numInput("civic_distance_km", "e.g. 0.5"))}
          {row("Land Level", selectInput("land_level", [
            { value: "At Road Level", label: "At Road Level" },
            { value: "Above Road", label: "Above Road" },
            { value: "Below Road", label: "Below Road" },
          ]))}
          {row("Plot Shape", selectInput("plot_shape", [
            { value: "Regular", label: "Regular" },
            { value: "Irregular", label: "Irregular" },
          ]))}
          {row("Road Available", yesNo("road_available"))}
          {row("Road Type", textInput("road_type", "Paved / Unpaved / Kutcha"))}
          {row("Road Width Over 20ft", yesNo("road_width_over20ft"))}
          {row("Is Landlocked", yesNo("is_landlocked"))}
          {row("Faces Main Road", yesNo("faces_main_road"))}
          {row("Faces Colony Road", yesNo("faces_colony_road"))}
          {row("Park Adjacent", yesNo("park_adjacent"))}
          {row("Water Available", yesNo("water_available"))}
          {row("Sewerage Available", yesNo("sewerage_available"))}
          {row("Power Available", yesNo("power_available"))}
          {row("Is Corner Plot", yesNo("is_corner_plot"))}
          {row("Occupancy Status", selectInput("occupancy_status", [
            { value: "Self Occupied", label: "Self Occupied" },
            { value: "Tenant", label: "Tenant" },
            { value: "Vacant", label: "Vacant" },
            { value: "Under Construction", label: "Under Construction" },
          ]))}
        </div>
      ))}

      {/* Section C — Boundaries & Dimensions */}
      {card("C — Boundaries & Dimensions", (
        <div>
          {row("Boundary North", textInput("boundary_north"))}
          {row("Boundary South", textInput("boundary_south"))}
          {row("Boundary East", textInput("boundary_east"))}
          {row("Boundary West", textInput("boundary_west"))}
          {row("Dimension North (m)", numInput("dim_north_m"))}
          {row("Dimension South (m)", numInput("dim_south_m"))}
          {row("Dimension East (m)", numInput("dim_east_m"))}
          {row("Dimension West (m)", numInput("dim_west_m"))}
          {row("Dimensions Match Deed", yesNo("dimensions_match"))}
        </div>
      ))}

      {/* Section D — Building Details */}
      {card("D — Building Details", (
        <div>
          {row("Building Type", textInput("building_type", "RCC / Load Bearing"))}
          {row("Construction Type", textInput("construction_type"))}
          {row("Construction Spec (floor-wise)", textInput("construction_spec_floorwise", "e.g. GF RCC frame; FF ..."))}
          {row("Year Built", numInput("year_built", "e.g. 2005"))}
          {row("Number of Floors", numInput("floors_count"))}
          {row("Ground Floor Height (m)", numInput("gf_height_m"))}
          {row("First Floor Height (m)", numInput("ff_height_m"))}
          {row("Ground Floor Plinth Area (sqmt)", numInput("gf_plinth_sqmt"))}
          {row("First Floor Plinth Area (sqmt)", numInput("ff_plinth_sqmt"))}
          {row("Exterior Condition", selectInput("condition_exterior",
            CONDITION_OPTIONS.map((o) => ({ value: o, label: o }))
          ))}
          {row("Interior Condition", selectInput("condition_interior",
            CONDITION_OPTIONS.map((o) => ({ value: o, label: o }))
          ))}
          {row("Estimated Future Life (years)", numInput("future_life_yrs"))}
        </div>
      ))}

      {/* Section E — Services */}
      {card("E — Services", (
        <div>
          {row("Wiring Type", textInput("wiring_type", "e.g. Concealed / Open"))}
          {row("Fittings Class", textInput("fittings_class", "e.g. Standard / Superior"))}
          {row("Electrical Installation", textInput("electrical_installation", "e.g. concealed, ordinary"))}
          {row("Plumbing Installation", textInput("plumbing_installation", "e.g. 2 WC, 2 wash basins, 1 HP pump"))}
          {row("WC Count", numInput("wc_count"))}
          {row("Washbasin Count", numInput("washbasin_count"))}
          {row("Water Pump", yesNo("water_pump"))}
          {row("Air-Conditioning", yesNo("air_conditioning"))}
          {row("Air-Conditioning Note", textInput("air_conditioning_note", "optional, printed instead of Yes/No"))}
          {row("Fire-Fighting", yesNo("fire_fighting"))}
          {row("Fire-Fighting Note", textInput("fire_fighting_note", "optional, e.g. Fire fighting system is installed."))}
          {row("Rain-Water Harvesting", yesNo("rain_water_harvesting"))}
          {row("Rain-Water Harvesting Note", textInput("rain_water_note", "optional, e.g. Rain water harvesting tank is constructed."))}
        </div>
      ))}

      {/* Section F — Field Notes */}
      {card("F — Field Notes", (
        <Textarea
          value={form.field_notes ?? ""}
          onChange={(e) => set("field_notes", e.target.value)}
          placeholder="General observations, notes for the drafter..."
          rows={5}
          className="w-full text-sm"
        />
      ))}

      {/* Section G — Photos */}
      {card("G — Photos", (
        <div className="space-y-4">
          {/* Upload controls */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide font-medium block mb-1">
                Category
              </label>
              <select
                value={photoCategory}
                onChange={(e) => setPhotoCategory(e.target.value)}
                className="w-full rounded border border-gray-200 px-3 py-1.5 text-sm bg-white text-gray-900 focus:border-gray-400 focus:outline-none"
              >
                {photoCategories.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide font-medium block mb-1">
                Caption
              </label>
              <input
                type="text"
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="Brief description"
                className="w-full rounded border border-gray-200 px-3 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
              />
            </div>
          </div>
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDraggingPhotos(true)
            }}
            onDragLeave={() => setIsDraggingPhotos(false)}
            onDrop={handlePhotoDrop}
            className={`rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
              isDraggingPhotos ? "border-gray-900 bg-gray-50" : "border-gray-200"
            }`}
          >
            <p className="text-sm text-gray-600 mb-1">
              Drag-select multiple photos in File Explorer (click-drag a box around them — no Ctrl/Shift needed), then drop them here.
            </p>
            <p className="text-xs text-gray-400 mb-3">or</p>
            <label className="inline-flex cursor-pointer items-center rounded border-0 bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200">
              Browse files
              <input
                type="file"
                accept="image/jpeg,image/png,image/heic,image/*"
                multiple
                onChange={(e) => addPhotoFiles(Array.from(e.target.files ?? []))}
                className="hidden"
              />
            </label>
          </div>

          {photoFiles.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-gray-500">
                {photoFiles.length} photo{photoFiles.length > 1 ? "s" : ""} ready — will be tagged{" "}
                <span className="font-medium">{ALL_PHOTO_CATEGORIES.find((c) => c.value === photoCategory)?.label}</span>.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {photoFiles.map((f, i) => (
                  <span key={`${f.name}_${f.size}_${i}`} className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-1 text-xs text-gray-600">
                    {f.name}
                    <button
                      onClick={() => setPhotoFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-gray-400 hover:text-gray-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <button
                onClick={handlePhotoUpload}
                disabled={uploading}
                className="rounded-md bg-gray-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-gray-700 transition-colors disabled:opacity-40"
              >
                {uploading
                  ? `Uploading ${uploadProgress?.done ?? 0}/${uploadProgress?.total ?? photoFiles.length}…`
                  : `Upload ${photoFiles.length} photo${photoFiles.length > 1 ? "s" : ""}`}
              </button>
            </div>
          )}

          {/* Photo grid */}
          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              {photos.map((photo) => (
                <div key={photo.id} className="relative group rounded-lg overflow-hidden border bg-gray-50">
                  <img
                    src={photo.view_url}
                    alt={photo.caption ?? "Site photo"}
                    className="w-full aspect-square object-cover"
                  />
                  <div className="px-2 py-1.5">
                    <p className="text-xs font-medium text-gray-600">
                      {ALL_PHOTO_CATEGORIES.find((c) => c.value === photo.category)?.label ?? photo.category}
                    </p>
                    {photo.caption && (
                      <p className="text-xs text-gray-400 truncate">{photo.caption}</p>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeletePhoto(photo.id)}
                    disabled={deletingPhotoId === photo.id}
                    className="absolute top-1.5 right-1.5 rounded bg-black/50 px-1.5 py-0.5 text-xs text-white opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-40"
                  >
                    {deletingPhotoId === photo.id ? "..." : "Delete"}
                  </button>
                </div>
              ))}
            </div>
          )}

          {photos.length === 0 && (
            <p className="text-sm text-gray-400 py-2">No photos uploaded yet.</p>
          )}
        </div>
      ))}

      {/* Bottom save bar */}
      <div className="flex items-center justify-end gap-3 pb-8">
        {saveStatus === "saving" && <span className="text-xs text-gray-400">Saving...</span>}
        {saveStatus === "saved" && <span className="text-xs text-green-600">Saved</span>}
        <button
          onClick={handleSaveNow}
          disabled={saveStatus === "saving"}
          className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-40"
        >
          Save Progress
        </button>
        {!isCompleted && (
          <button
            onClick={handleComplete}
            disabled={completing}
            className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800 transition-colors disabled:opacity-40"
          >
            {completing ? "Completing..." : "Mark Complete"}
          </button>
        )}
      </div>
    </div>
  )
}
