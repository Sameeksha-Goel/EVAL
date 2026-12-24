import Docxtemplater from "docxtemplater"
import PizZip from "pizzip"
import fs from "fs"
import path from "path"
import { prisma } from "@/lib/db/prisma"
import { downloadFileBuffer } from "@/lib/storage/s3"
import { FIRM_ACRE_SQMT } from "@/lib/valuation/acre"
import {
  appendEnclosures, categoryLabel, circleRateBookPages, enclosuresList, googleStaticMap, prepareImages, toPortrait,
  type EnclosureSection,
} from "@/lib/reports/enclosures"
import { numberToIndianWords, formatDate } from "@/lib/reports/generate-html"

// Firm's own report format (Sections I–XIV + Declaration + Format F), built from a real signed report.
const TEMPLATE = "public/templates/firm_report_template.docx"
const STAMP = "public/assets/firm_stamp.png"

/** Indian grouping, 2 decimals: 25730000 -> "2,57,30,000.00". */
const inr = (n: unknown) =>
  Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const NATURE: Record<string, string> = {
  residential: "Residential",
  commercial: "Commercial",
  industrial: "Industrial",
  agricultural: "Agricultural",
}
const PURPOSE: Record<string, string> = { housing_loan: "Housing Loan", cc_limit: "C.C. limit", lap: "Loan Against Property" }
const STOREYS = ["", "Single", "Two", "Three", "Four", "Five", "Six"]
/** Areas as the firm prints them: Indian grouping, up to 4 decimals (5,058.575 / 526.0918). */
const sqm = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 4 })
const acre = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 5 })
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"]

/**
 * Section II item 8 khasra table. Consecutive rows of the same deed form one
 * group: S.N., deed no. and owner print on the group's first row only.
 */
export function parcelTable(parcels: { deedNo: string; owner: string; khasra: string; acres: number; sqmt: number }[]) {
  let group = -1
  const rows = parcels.map((p, i) => {
    const first = i === 0 || p.deedNo !== parcels[i - 1].deedNo || !p.deedNo
    if (first) group += 1
    return {
      sn: first ? `(${ROMAN[group] ?? group + 1}).` : "",
      deed_no: first ? p.deedNo : "",
      owner: first ? p.owner : "",
      khasra: p.khasra,
      area_acre: acre(p.acres),
      area_sqmt: sqm(p.sqmt),
    }
  })
  const totalSqmt = parcels.reduce((s, p) => s + p.sqmt, 0)
  const totalAcres = parcels.reduce((s, p) => s + p.acres, 0)
  return { rows, totalSqmt, totalAcre: parcels.length ? acre(totalAcres) : "", totalSqmtText: parcels.length ? sqm(totalSqmt) : "" }
}

/** X.12 / X.13 / XI.02: the valuer's note if given, else Yes-wording / "No"; unanswered = "—". */
export function siteFlag(answer: boolean | null | undefined, note: string | null | undefined, yesText: string): string {
  if (note?.trim()) return note.trim()
  if (answer == null) return "—"
  return answer ? yesText : "No"
}

/** Shape of ValuationResult.calculation_inputs written by lib/valuation/adapter (Decimals as strings). */
type Snapshot = {
  input: {
    netPlotAreaSqmt: string | number
    constructionCircleRate: string | number
    adoptedLandRate: string | number
    floors: { ageYears?: number | null }[]
    extraItems?: Item[]
    amenities?: Item[]
    miscellaneous?: Item[]
    services?: Item[]
    firmSettings: { realisablePct: string | number; distressPct: string | number; buildingTotalLifeYears: number }
  }
  result: {
    circle: {
      effectiveLandRate: string
      totalAdjustmentPct: string
      landValue: string
      constructionArea: string
      buildingValue: string
      boundaryWallValue: string
      guidelineValueRaw: string
      guidelineValue: string
    }
    market: {
      landValue: string
      buildingValue: string
      totalMarketValue: string
      fairMarketValue: string
      realisableValue: string
      distressValue: string
      floors: {
        floorLabel: string
        plinthAreaSqmt: string
        replacementRate: string
        replacement: string
        depreciationPct: string
        depreciation: string
        netValue: string
      }[]
    }
  }
}
type Item = { label: string; value: string | number }

/**
 * Plot-area lines (items II.8-10 and Part A). With a map area the page shows
 * "map - road widening = net", and that must add up: throws if the saved net
 * plot area disagrees (valuation not recalculated after editing the map area).
 */
export function plotAreaLines(a: { deedArea: number; mapArea: number; roadWidening: number; net: number; compounded: boolean }) {
  if (a.mapArea && Math.abs(a.mapArea - a.roadWidening - a.net) > 0.005)
    throw new Error(
      `Net plot area ${inr(a.net)} does not equal map area ${inr(a.mapArea)} minus road widening ${inr(a.roadWidening)}. Open Valuation and click Calculate.`,
    )
  const gross = a.mapArea || a.net + a.roadWidening
  return {
    area_deeds_line: a.deedArea ? `${sqm(a.deedArea)} Sqmt.  (As per deeds)` : "",
    area_map_line: a.mapArea ? `${inr(a.mapArea)} Sqmt.    (As per ${a.compounded ? "compounded map" : "map"})` : "",
    road_widening_area: a.roadWidening ? `${inr(a.roadWidening)} Sqmt.` : "Nil",
    net_area_working: a.roadWidening ? `${inr(gross)} – ${inr(a.roadWidening)} = ${inr(a.net)} Sqmt.` : `${inr(a.net)} Sqmt.`,
  }
}

/** Items III.2 / IV.17: approved map, then compounded map, each with its date. */
export function mapsText(m: { approvedNo: string; approvedDate: string; compoundedNo: string; compoundedDate: string }): string {
  const line = (kind: string, no: string, date: string) => `${kind} map no. ${no}${date ? ` dated ${date}` : ""}`
  const lines = [
    m.approvedNo && line("Approved", m.approvedNo, m.approvedDate),
    m.compoundedNo && line("Compounded", m.compoundedNo, m.compoundedDate),
  ].filter(Boolean)
  return lines.length ? lines.map((l, i) => `${i + 1}. ${l}`).join("\n") : "N.A."
}

/** Letterhead logo box height; width follows the logo's aspect ratio. */
const LOGO_HEIGHT_EMU = 1080000 // ~3 cm

/**
 * Swap the template's placeholder logo (word/media/logo.png) for the firm's
 * PNG and resize its box to the logo's aspect ratio. PNG only: the template
 * declares the part as image/png.
 */
export function setHeaderLogo(zip: PizZip, png: Buffer): void {
  if (png.subarray(1, 4).toString() !== "PNG") throw new Error("Firm logo must be a PNG file.")
  const w = png.readUInt32BE(16)
  const h = png.readUInt32BE(20)
  const cx = Math.round((LOGO_HEIGHT_EMU * w) / h)
  zip.file("word/media/logo.png", png)
  const hdr = zip.file("word/header1.xml")!.asText()
  zip.file(
    "word/header1.xml",
    hdr.replace(/(<wp:extent|<a:ext) cx="\d+" cy="\d+"/g, `$1 cx="${cx}" cy="${LOGO_HEIGHT_EMU}"`),
  )
}

/** Enclosure pages in the firm's standard order, from uploads (+ Phase 2 stubs). */
async function loadEnclosures(
  caseId: string,
  gps: { lat?: number | null; lng?: number | null },
  locality: string | null | undefined,
): Promise<EnclosureSection[]> {
  const [docs, photos] = await Promise.all([
    prisma.document.findMany({
      where: { case_id: caseId, document_type: { in: ["key_plan", "google_map", "circle_rate_doc"] } },
      orderBy: { uploaded_at: "asc" },
    }),
    prisma.sitePhoto.findMany({ where: { case_id: caseId }, orderBy: [{ photo_order: "asc" }, { uploaded_at: "asc" }] }),
  ])
  // Each upload may yield several images (one per PDF page); unreadable files yield none.
  const prep = async (bufs: (Buffer | null)[], captions: (string | undefined)[] = []) =>
    (await Promise.all(bufs.map((b, i) => (b ? prepareImages(b, captions[i]) : [])))).flat()
  const fetchDocs = async (type: string) =>
    Promise.all(docs.filter((d) => d.document_type === type).map((d) => downloadFileBuffer(d.file_url)))

  const googleUploads = await fetchDocs("google_map")
  const circleUploads = await fetchDocs("circle_rate_doc")
  return [
    { title: "LOCATION PLAN", listText: "Location / key plan of the property", images: await prep(await fetchDocs("key_plan")) },
    {
      title: "GOOGLE MAP",
      listText: "Screen shot (in hard copy) of global positioning system (GPS) / Google map",
      // Uploaded screenshot wins; else Phase 2 auto-generated map (stub returns null today).
      images: await prep(googleUploads.length ? googleUploads : [await googleStaticMap(gps.lat, gps.lng)]),
    },
    {
      title: "CIRCLE RATE (GUIDELINE RATE)",
      listText: "Circle rate (guideline rate) list of the locality",
      images: await prep(circleUploads.length ? circleUploads : await circleRateBookPages(locality)),
    },
    {
      title: "PHOTOGRAPHS OF THE PROPERTY",
      listText: "Photographs of the property",
      grid: true,
      images: await Promise.all(
        (
          await prep(
            await Promise.all(photos.map((ph) => downloadFileBuffer(ph.file_url))),
            photos.map((ph) => (ph.category ? categoryLabel(ph.category) : (ph.caption ?? "Photograph"))),
          )
        ).map(toPortrait),
      ),
    },
  ]
}

export async function generateDocxReport(caseId: string): Promise<Buffer> {
  const c = await prisma.case.findUnique({ where: { id: caseId }, include: { firm: true } })
  if (!c) throw new Error(`Case not found: ${caseId}`)

  const [sv, vi, vr, fields, parcels] = await Promise.all([
    prisma.siteVisit.findFirst({ where: { case_id: caseId } }),
    prisma.valuationInput.findFirst({ where: { case_id: caseId }, orderBy: { created_at: "desc" } }),
    prisma.valuationResult.findFirst({ where: { case_id: caseId }, orderBy: { calculated_at: "desc" } }),
    prisma.extractedField.findMany({ where: { case_id: caseId } }),
    prisma.landParcel.findMany({ where: { caseId }, orderBy: { sortOrder: "asc" } }),
  ])

  const snap = vr?.calculation_inputs as Snapshot | null
  if (!snap?.result?.market) throw new Error("No valuation calculated yet: open Valuation and click Calculate first.")
  const { input, result } = snap
  const { circle, market } = result

  const get = (name: string) => {
    const f = fields.find((x) => x.field_name === name)
    // A reviewed value wins even when cleared to "" (e.g. deed boundaries the deed doesn't state).
    return (f?.verified_value ?? f?.field_value ?? "").trim()
  }
  const multi = (v: string) => v.split(/\s*&\s*/).map((x) => x.trim()).filter(Boolean)
  const nature = NATURE[c.property_nature ?? ""] ?? "Residential"

  // Owners: an "S/o X" entry typed into the owner list is the previous owner's father, not another owner.
  const owners: { name: string; father?: string }[] = []
  for (const raw of c.owner_names ?? []) {
    const n = raw.trim()
    const rel = n.match(/^(?:s|d|w)\s*\/\s*o\.?\s*(?:shri\s+)?(.+)$/i)
    if (rel && owners.length) owners[owners.length - 1].father = rel[1]
    else if (n) owners.push({ name: n })
  }
  const extractedFathers = multi(get("buyer_fathers")).map((f) => f.replace(/^s\s*\/\s*o\s*/i, ""))
  owners.forEach((o, i) => (o.father ??= c.owner_fathers?.[i] || (owners.length === 1 ? extractedFathers[0] : undefined)))
  const ownerFull = owners.map((o) => `Shri ${o.name}${o.father ? ` S/o Shri ${o.father}` : ""}`).join(" & ")
  // ponytail: account name parsed from the free-text purpose; add a Case field if this misses real cases.
  const account = c.purpose_of_val?.match(/M\/S\.?\s+[^,.;]+/i)?.[0].trim().toUpperCase() ?? ""

  // Deeds: registration_no / registration_date hold one entry per deed, joined with " & ".
  const regNos = multi(get("registration_no")).map((r) => r.replace(/\s*\(.*\)\s*$/, ""))
  const regDates = multi(get("registration_date")).map((d) => d.replace(/\//g, "."))
  const dateKey = (d = "") => d.split(".").reverse().join("")
  const deeds = regNos
    .map((no, i) => ({ no, date: regDates[i] ?? "" }))
    .sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)))
  const deedsText = deeds.length
    ? deeds.map((d, i) => `${i + 1}. Sale deed sl.no. ${d.no}${d.date ? ` dated ${d.date}` : ""}`).join("\n")
    : "Details to be verified from the original title deed."

  // Areas
  const net = Number(input.netPlotAreaSqmt)
  const roadWidening = Number(c.roadWideningDeductionSqmt ?? 0)
  const mapArea = Number(c.mapPlotAreaSqmt ?? 0)
  const parcelTbl = parcelTable(
    parcels.map((p) => ({
      deedNo: p.deedNo ?? "",
      owner: p.ownerNames.join(" & "),
      khasra: p.khasraNo ?? p.plotNo ?? "",
      acres: p.areaUnit === "acre" ? Number(p.areaValue) : Number(p.areaSqmt) / FIRM_ACRE_SQMT,
      sqmt: Number(p.areaSqmt),
    })),
  )
  const parcelsTotal = parcelTbl.totalSqmt
  const deedArea = parcelsTotal || Number(c.totalPlotAreaSqmt ?? 0) || Number(get("area_sqmt")) || 0

  // Building
  const floorRows = market.floors.map((f, i) => {
    const age = input.floors[i]?.ageYears
    return {
      sn: `${i + 1}.`,
      label: f.floorLabel,
      plinth: inr(f.plinthAreaSqmt),
      age: age != null ? `${age} Year` : "—",
      rate: inr(f.replacementRate),
      replacement: inr(f.replacement),
      depreciation: Number(f.depreciationPct) === 0 ? "Nil" : inr(f.depreciation),
      net: inr(f.netValue),
    }
  })
  const storeys = market.floors.filter((f) => !/terrace|mumty|basement/i.test(f.floorLabel)).length
  const description = storeys ? `${STOREYS[storeys] ?? storeys} storeyed ${nature} building.` : `${nature} plot.`
  const plinthTotal = Number(circle.constructionArea)
  const groundFloor = market.floors.find((f) => /g\.?\s*f/i.test(f.floorLabel)) ?? market.floors[0]
  const totalLife = input.firmSettings.buildingTotalLifeYears
  const age = input.floors[0]?.ageYears ?? (sv?.year_built ? new Date().getFullYear() - sv.year_built : null)

  // Part C: every lump-sum item the engine added to the market value.
  const items = [...(input.extraItems ?? []), ...(input.amenities ?? []), ...(input.miscellaneous ?? []), ...(input.services ?? [])]
  const itemRows = items.map((it, i) => ({
    sn: `${i + 1}.`,
    label: it.label.trim(),
    qty: "One Job",
    rate: "L.Sum",
    replacement: inr(it.value),
    depreciation: "Nil",
    net: inr(it.value),
  }))
  const itemsTotal = items.reduce((s, it) => s + Number(it.value), 0)

  // Circle rate
  const eff = Number(circle.effectiveLandRate)
  const uplift = Number(circle.totalAdjustmentPct)
  const baseRate = uplift ? eff / (1 + uplift / 100) : eff
  const circleWorking = uplift ? `Rs. ${inr(baseRate)} + ${uplift}% = Rs. ${inr(eff)} per Sqmt.` : `Rs. ${inr(eff)} per Sqmt.`
  const cc = Number(input.constructionCircleRate)
  const mult = Number(vi?.construction_circle_multiplier ?? 0)
  const bw = Number(circle.boundaryWallValue)
  const cls = vi?.construction_class ?? "Construction"
  const tinShed = Number(vi?.tin_shed_circle_rate ?? 0)

  // Site
  const yes = (b: boolean | null | undefined) => (b ? "Yes" : "No")
  const siteBounds = { east: sv?.boundary_east, west: sv?.boundary_west, north: sv?.boundary_north, south: sv?.boundary_south }
  const road = Object.values(siteBounds).find((b) => b && /road/i.test(b))
  const deedBounds = (["east", "west", "north", "south"] as const)
    .map((k) => [k, get(`boundary_${k}`)] as const)
    .filter(([, v]) => v)
  const dim = (m: number | null | undefined) => (m != null ? `${m} m.` : "—")
  const dot = (d: string) => d.replace(/\//g, ".")
  const maps = mapsText({
    approvedNo: c.approved_map_no ?? (get("approved_map_no") || get("permit_no")),
    approvedDate: c.approved_map_date ?? dot(get("approved_map_date") || get("permit_date")),
    compoundedNo: c.compounded_map_no ?? get("compounded_map_no"),
    compoundedDate: c.compounded_map_date ?? dot(get("compounded_map_date")),
  })

  const saleConsideration = Number(get("sale_consideration")) || 0
  const stampDuty = Number(get("stamp_duty_amount")) || 0
  if (!c.date_valuation) throw new Error("No valuation date: set 'Date of valuation' on the Valuation page first.")
  const dateValuation = formatDate(c.date_valuation)

  const enclosures = await loadEnclosures(caseId, { lat: sv?.gps_lat, lng: sv?.gps_lng }, vi?.circle_rate_locality)

  const data = {
    enclosures_list: enclosuresList(enclosures),
    // Letterhead (word/header1.xml), repeated on every page.
    firm_name: c.firm.name,
    firm_address: [c.firm.address, c.firm.city].filter(Boolean).join(", "),
    firm_phone: c.firm.phone ?? "",
    firm_email: c.firm.email ?? "",
    valuer_designation: c.firm.valuer_designation ?? "",
    valuer_reg_no: c.firm.valuer_reg_no ?? "",
    fiv_reg_no: c.firm.fiv_reg_no ?? "",
    ibbi_reg_no: c.firm.ibbi_reg_no ?? "",
    valuer_name: c.firm.valuer_name ?? "",
    date_inspection: formatDate(c.date_inspection ?? sv?.visited_at ?? null),
    date_valuation: dateValuation,
    date_appointment: formatDate(c.date_received),
    deeds_text: deedsText,
    owner_full: ownerFull,
    owner_mobile_line: c.owner_mobile ? `Mobile No. ${c.owner_mobile}` : "",
    account_name: account,
    account_clause: account ? ` On account of ${account}` : "",
    bank_full: [c.bank_name, c.bank_branch].filter(Boolean).join(", ") + ".",
    appointing_text: `For ${PURPOSE[c.purpose_of_valuation ?? ""] ?? "valuation"}, ${[c.bank_name, c.bank_branch].filter(Boolean).join(", ")}.`,
    occupancy: /self|owner/i.test(sv?.occupancy_status ?? "") ? "Occupied by owner." : (sv?.occupancy_status ?? "—"),
    property_description: description,
    property_address: (c.property_address ?? "").replace(/([^.])\s*$/, "$1."),
    city: c.district ?? "",
    area_type: `${nature} area`,
    type_of_use: nature,
    locality_type: sv?.locality_type ?? "—",
    surrounding_use: sv?.surrounding_use ? `${sv.surrounding_use} Area` : "—",
    surrounding_land_use: sv?.surrounding_use ?? "—",
    gps_lat: sv?.gps_lat ?? "",
    gps_lng: sv?.gps_lng ?? "",

    ...plotAreaLines({ deedArea, mapArea, roadWidening, net, compounded: !!(c.compounded_map_no ?? get("compounded_map_no")) }),
    net_area: inr(net),
    parcels: parcelTbl.rows,
    parcels_total_acre: parcelTbl.totalAcre,
    parcels_total_sqmt: parcelTbl.totalSqmtText,
    survey_no: c.plot_number ? `${get("khata_number") ? "Khasra" : "Plot"} No. ${c.plot_number}` : "—",

    abutting_road_text: road ? `Abutting on ${road}` : "—",
    road_access_text: road ? `Yes, ${road}.` : yes(sv?.road_available),
    dim_deed: "Not mentioned", // deed dimensions are not extracted
    dim_east_site: dim(sv?.dim_east_m),
    dim_west_site: dim(sv?.dim_west_m),
    dim_north_site: dim(sv?.dim_north_m),
    dim_south_site: dim(sv?.dim_south_m),
    adjoining_deed_text: deedBounds.length
      ? deedBounds.map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)}: ${v}`).join("\n")
      : "Not mentioned",
    adj_east: siteBounds.east ?? "—",
    adj_west: siteBounds.west ?? "—",
    adj_north: siteBounds.north ?? "—",
    adj_south: siteBounds.south ?? "—",

    plinth_total: inr(plinthTotal),
    carpet_area: inr(plinthTotal * 0.8), // firm convention: carpet = 80% of plinth
    ground_coverage: groundFloor ? inr(groundFloor.plinthAreaSqmt) : "—",
    far_consumed: net ? (plinthTotal / net).toFixed(2) : "—",
    maps_text: maps,
    map_authority: c.map_authority || get("authority_name") || "—",

    water: yes(sv?.water_available),
    sewerage: yes(sv?.sewerage_available),
    power: yes(sv?.power_available),
    civic_distance: sv?.civic_distance_km != null ? sv.civic_distance_km.toFixed(2) : "—",
    comparable_text: vi?.comparable_found ? (vi.comparable_ref ?? "Available") : "Not available",
    construction_class: vi?.construction_class ?? sv?.construction_type ?? "—",
    construction_type: sv?.construction_type ?? "—",
    age_text: age != null ? `${age} Years (Residual age ${totalLife - age} years)` : "—",
    total_life: totalLife,
    common_facilities: yes(sv?.water_pump || sv?.has_lift),
    air_conditioning: siteFlag(sv?.air_conditioning, sv?.air_conditioning_note, "Yes"),
    fire_fighting: siteFlag(sv?.fire_fighting, sv?.fire_fighting_note, "Fire fighting system is installed."),
    rain_water: siteFlag(sv?.rain_water_harvesting, sv?.rain_water_note, "Rain water harvesting tank is constructed."),

    // Row label is the locality only; circle_rate_ref is an internal note and is not printed.
    circle_rate_line: `${vi?.circle_rate_locality || "Guideline rate"}  :  ${circleWorking}`,
    circle_rate_working: circleWorking,
    construction_circle_line: [
      mult ? `(${cls})  :  Rs. ${inr(cc / mult)} x ${mult.toFixed(2)} = Rs. ${inr(cc)} per Sqmt.` : `(${cls})  :  Rs. ${inr(cc)} per Sqmt.`,
      tinShed && (mult ? `(Tin shed)  :  Rs. ${inr(tinShed)} x ${mult.toFixed(2)} = Rs. ${inr(tinShed * mult)} per Sqmt.` : `(Tin shed)  :  Rs. ${inr(tinShed)} per Sqmt.`),
    ].filter(Boolean).join("\n"),
    guideline_formula: `(${inr(net)} X ${inr(eff)}) + (${inr(plinthTotal)} X ${inr(cc)})${bw ? ` + ${inr(bw)}` : ""}`,
    guideline_terms: `Rs. ${inr(circle.landValue)} + Rs. ${inr(circle.buildingValue)}${bw ? ` + Rs. ${inr(bw)}` : ""}`,
    guideline_raw: inr(circle.guidelineValueRaw),
    guideline_value: inr(circle.guidelineValue),
    guideline_words: numberToIndianWords(Number(circle.guidelineValue)),

    adopted_rate: inr(input.adoptedLandRate),
    market_rate_basis: vi?.market_rate_basis ?? "",
    market_land_value: inr(market.landValue),
    floors: floorRows,
    building_total: inr(market.buildingValue),
    items: itemRows,
    items_total: inr(itemsTotal),
    market_total_raw: inr(market.totalMarketValue),
    fair_market_value: inr(market.fairMarketValue),
    fmv_words: numberToIndianWords(Number(market.fairMarketValue)),

    purchase_dates: deeds.map((d) => d.date).filter(Boolean).join(" & ") || "—",
    purchase_price: saleConsideration ? inr(saleConsideration) : "—",
    // Book value = consideration + stamp duty (matches the firm's signed reports).
    book_value: saleConsideration ? inr(saleConsideration + stampDuty) : "—",
    realisable_value: inr(market.realisableValue),
    realisable_pct: Number(input.firmSettings.realisablePct),
    distress_value: inr(market.distressValue),
    distress_pct: Number(input.firmSettings.distressPct),
  }

  const zip = new PizZip(fs.readFileSync(path.join(process.cwd(), TEMPLATE)))
  if (c.firm.logo_url) setHeaderLogo(zip, await downloadFileBuffer(c.firm.logo_url))
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true, nullGetter: () => "" })
  doc.render(data)
  // Firm's round seal on every enclosure page; skipped until the asset is added.
  const stampPath = path.join(process.cwd(), STAMP)
  appendEnclosures(doc.getZip(), enclosures, fs.existsSync(stampPath) ? fs.readFileSync(stampPath) : null)
  return doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" })
}
