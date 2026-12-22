import Docxtemplater from "docxtemplater"
import PizZip from "pizzip"
import ImageModule from "docxtemplater-image-module-free"
import fs from "fs"
import path from "path"
import { prisma } from "@/lib/db/prisma"
import { downloadFileBuffer } from "@/lib/storage/s3"
import { formatIndianCurrency, numberToIndianWords, formatDate } from "@/lib/reports/generate-html"
import { resolveRealisablePct, resolveDistressPct } from "@/lib/valuation/percentages"

// 10x10 white PNG, used as a placeholder when an attachment/photo is missing
const PLACEHOLDER_IMAGE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAFUlEQVR4nGP8//8/A27AhEduBEsDAKXjAxF9kqZqAAAAAElFTkSuQmCC",
  "base64"
)

const IMAGE_SIZES: Record<string, [number, number]> = {
  key_plan: [482, 648],
  google_map: [482, 238],
  circle_rate_doc: [482, 648],
  photo_1: [216, 162],
  photo_2: [216, 162],
  photo_3: [216, 162],
  photo_4: [216, 162],
  photo_5: [216, 162],
}

async function downloadByFileUrl(label: string, fileUrl: string | undefined): Promise<Buffer> {
  if (fileUrl) {
    let key = fileUrl
    try {
      key = new URL(fileUrl).pathname.slice(1)
    } catch {
      // fileUrl is not a full URL — treat it as a raw S3 key
    }
    console.log(`[report] ${label} file_url:`, fileUrl)
    console.log(`[report] ${label} s3 key:`, key)
    try {
      const buf = await downloadFileBuffer(key)
      console.log(`[report] ${label} download: success (${buf.length} bytes)`)
      return buf
    } catch (err) {
      console.log(`[report] ${label} download: failed —`, err instanceof Error ? err.message : err)
    }
  } else {
    console.log(`[report] ${label}: no file_url — using placeholder`)
  }
  return PLACEHOLDER_IMAGE
}

export async function generateDocxReport(caseId: string): Promise<Buffer> {
  const caseData = await prisma.case.findUnique({
    where: { id: caseId },
    include: { firm: { include: { settings: true } } },
  })
  if (!caseData) throw new Error(`Case not found: ${caseId}`)

  const [siteVisit, valInputs, valResults, extractedFields, documents] = await Promise.all([
    prisma.siteVisit.findFirst({
      where: { case_id: caseId },
      include: { photos: { orderBy: { photo_order: "asc" }, take: 5 } },
    }),
    prisma.valuationInput.findFirst({ where: { case_id: caseId }, orderBy: { created_at: "desc" } }),
    // Latest run only: an unordered findFirst could pick a stale calculation.
    prisma.valuationResult.findFirst({ where: { case_id: caseId }, orderBy: { calculated_at: "desc" } }),
    prisma.extractedField.findMany({ where: { case_id: caseId } }),
    prisma.document.findMany({ where: { case_id: caseId } }),
  ])

  console.log(
    "[report] documents:",
    documents.map((d) => ({ type: d.document_type, hasUrl: !!d.file_url }))
  )
  console.log("[report] site photos:", siteVisit?.photos?.length ?? 0)
  console.log(
    "[report] key_plan doc:",
    documents.find((d) => d.document_type === "key_plan") ? "found — attempting download" : "no doc — using placeholder"
  )
  console.log(
    "[report] google_map doc:",
    documents.find((d) => d.document_type === "google_map") ? "found — attempting download" : "no doc — using placeholder"
  )
  console.log(
    "[report] circle_rate_doc doc:",
    documents.find((d) => d.document_type === "circle_rate_doc") ? "found — attempting download" : "no doc — using placeholder"
  )

  function getField(fieldName: string): string {
    const field = extractedFields.find((f) => f.field_name === fieldName)
    if (!field) return ""
    return field.verified_value || field.field_value || ""
  }

  // Entries like "S/o N.K. Gupta" are a father's name typed into the owner list, not a second owner.
  const RELATION = /^\s*(s|d|w)\s*\/\s*o\b/i
  const ownerNames = (caseData.owner_names ?? []).map((n) => n.trim()).filter((n) => n && !RELATION.test(n))

  const NATURE: Record<string, string> = {
    residential: "Residential",
    commercial: "Commercial",
    industrial: "Industrial",
    agricultural: "Agricultural",
  }
  const nature = NATURE[caseData.property_nature ?? ""] ?? "Residential"

  // The template already prints "Rs." before every amount, so strip the formatter's own prefix.
  const money = (n: number) => formatIndianCurrency(n).replace(/^Rs\.\s*/, "")

  // Engine snapshot from the latest calculation: effective circle rate + per-floor depreciation.
  const snapshot = (valResults?.calculation_inputs ?? null) as {
    result?: {
      circle?: { effectiveLandRate?: string; totalAdjustmentPct?: string }
      market?: { buildingValue?: string; floors?: { floorLabel: string; depreciationPct: string }[] }
    }
  } | null
  const baseCircleRate = Number(valInputs?.land_circle_rate ?? 0)
  const effectiveCircleRate = Number(snapshot?.result?.circle?.effectiveLandRate ?? baseCircleRate)
  const upliftPct = Number(snapshot?.result?.circle?.totalAdjustmentPct ?? 0)
  const landCircleRateWorking =
    upliftPct > 0
      ? `Rs. ${money(baseCircleRate)} + ${upliftPct}% = Rs. ${money(effectiveCircleRate)}`
      : `Rs. ${money(effectiveCircleRate)}`

  const floorDep = snapshot?.result?.market?.floors ?? []
  const depreciationText =
    floorDep.length === 0
      ? "No building is valued."
      : floorDep.every((f) => Number(f.depreciationPct) === 0)
        ? "Depreciation: Nil, as assessed by the valuer."
        : "Depreciation as assessed by the valuer: " +
          floorDep.map((f) => `${f.floorLabel} ${Number(f.depreciationPct)}%`).join(", ") + "."

  const netArea = caseData.netPlotAreaSqmt?.toString() ?? caseData.area_sqmt?.toString() ?? ""

  // Deeds: registration_no / registration_date hold one entry per deed, joined with " & ".
  const splitMulti = (v: string) => v.split(/\s*&\s*/).map((x) => x.trim()).filter(Boolean)
  const regNos = splitMulti(getField("registration_no")).map((r) => r.replace(/\s*\(.*\)\s*$/, ""))
  const regDates = splitMulti(getField("registration_date")).map((d) => d.replace(/\//g, "."))
  const deedRefs = regNos.map((no, i) => `sale deed no. ${no}${regDates[i] ? ` dated ${regDates[i]}` : ""}`)
  const saleDeedDocs = documents.filter((d) => d.document_type === "sale_deed").length
  const titleDeedCount = deedRefs.length || saleDeedDocs || 1
  const subRegistrar = getField("sub_registrar_office")
  const titleDeedText = deedRefs.length
    ? `The relevant document${deedRefs.length > 1 ? "s" : ""} for the subject property in the opinion of this valuer ${deedRefs.length > 1 ? "are" : "is"} ${deedRefs.join(" and ")}, registered in the office of ${subRegistrar || "the Sub-Registrar"}.`
    : "Registration details of the title deed are to be verified from the original document."

  // Approved map: from a map-certificate extraction if there is one; otherwise say so (never a placeholder number).
  const mapRef = [getField("permit_no"), getField("permit_date") && `dated ${getField("permit_date")}`].filter(Boolean).join(" ")
  const approvedMapRef = mapRef ? `Approved map no. ${mapRef}` : "Not available in the documents provided"

  const realisablePct = resolveRealisablePct(valInputs, caseData.firm.settings) * 100
  const distressPct = resolveDistressPct(valInputs, caseData.firm.settings) * 100
  const pctText = (n: number) => String(Math.round(n * 100) / 100)

  const deedBoundary = (name: string) => getField(name) || "Not mentioned"


  const templateData = {
    date_valuation: formatDate(caseData.date_valuation ?? new Date()),
    date_inspection: formatDate(caseData.date_inspection ?? siteVisit?.visited_at ?? null),
    date_appointment: formatDate(caseData.date_received),

    purpose_of_valuation:
      `Valuation Report to determine the Market Value ` +
      `of the property for ${caseData.bank_name}, ${caseData.bank_branch}.`,

    owner_name_full: ownerNames.join(" & "),
    ownership_type: ownerNames.length > 1 ? "Joint ownership" : "Individual ownership",

    // Registration serial is the deed's sl.no.; fall back to the stamp number for fields extracted before registration_no existed.
    sale_deed_ref: deedRefs.length
      ? deedRefs.map((r) => r.charAt(0).toUpperCase() + r.slice(1)).join(" & ")
      : `Sale deed sl.no. ${getField("e_stamp_cert_no")} dated ${getField("registration_date")}`,

    property_description: siteVisit?.building_type
      ? `${nature} property, ${siteVisit.building_type}. Freehold.`
      : `${nature} property. Freehold.`,

    // Template has one row per area type; only the matching row is answered.
    area_residential: nature === "Residential" ? "Residential Area" : "N.A.",
    area_commercial: nature === "Commercial" ? "Commercial Area" : "N.A.",
    area_industrial: nature === "Industrial" ? "Industrial Area" : "N.A.",
    type_of_use: nature,
    building_type_of_use: `${nature} building.`,
    approved_map_ref: approvedMapRef,
    depreciation_text: depreciationText,
    title_deed_count: String(titleDeedCount),
    title_deed_text: titleDeedText,
    realisable_pct: pctText(realisablePct),
    distress_pct: pctText(distressPct),
    distress_discount_pct: pctText(100 - distressPct),

    scope_of_valuation: "Good location",

    bank_name_full: `${caseData.bank_name}, ${caseData.bank_branch}.`,

    bank_purpose_text:
      `For ${caseData.purpose_of_val ?? "Home Loan"}, ` +
      `The Branch Manager of ${caseData.bank_name}, ${caseData.bank_branch}.`,

    property_address: caseData.property_address ?? "",
    plot_number: caseData.plot_number ?? "",
    city: caseData.district ?? "Moradabad",
    district: caseData.district ?? "",

    area_sqmt: netArea,
    area_classification: "Middle class",
    jurisdiction: "Corporation Limit",

    // Deed columns show only what the deed says; site values never fill them in.
    boundary_north_deed: deedBoundary("boundary_north"),
    boundary_south_deed: deedBoundary("boundary_south"),
    boundary_east_deed: deedBoundary("boundary_east"),
    boundary_west_deed: deedBoundary("boundary_west"),
    boundary_north_site: siteVisit?.boundary_north ?? "",
    boundary_south_site: siteVisit?.boundary_south ?? "",
    boundary_east_site: siteVisit?.boundary_east ?? "",
    boundary_west_site: siteVisit?.boundary_west ?? "",

    // Deed dimensions are not extracted yet, so the deed column must not copy the site measurements.
    dim_north_deed: "Not mentioned",
    dim_south_deed: "Not mentioned",
    dim_east_deed: "Not mentioned",
    dim_west_deed: "Not mentioned",
    dim_north_site: siteVisit?.dim_north_m?.toString() ?? "",
    dim_south_site: siteVisit?.dim_south_m?.toString() ?? "",
    dim_east_site: siteVisit?.dim_east_m?.toString() ?? "",
    dim_west_site: siteVisit?.dim_west_m?.toString() ?? "",

    gps_lat: siteVisit?.gps_lat?.toString() ?? "",
    gps_lng: siteVisit?.gps_lng?.toString() ?? "",

    locality_character: siteVisit?.locality_type ?? "",
    surrounding_use: siteVisit?.surrounding_use ?? "",
    flooding_risk: siteVisit?.flooding_risk ? "Yes" : "No",
    civic_distance: siteVisit?.civic_distance_km?.toString() ?? "",
    plot_shape: siteVisit?.plot_shape ?? "",
    corner_plot: siteVisit?.is_corner_plot ? "Corner plot" : "Intermittent plot",
    road_type: siteVisit?.road_type ?? "",
    road_available: siteVisit?.road_available ? "Yes" : "No",
    road_width: "",
    road_width_over20ft: siteVisit?.road_width_over20ft ? "More than 20'0\"" : "Less than 20'0\"",
    is_landlocked: siteVisit?.is_landlocked ? "Yes" : "No",
    water_available: siteVisit?.water_available ? "Yes" : "No",
    sewerage_available: siteVisit?.sewerage_available ? "Yes" : "No",
    power_available: siteVisit?.power_available ? "Yes" : "No",
    occupancy_status: siteVisit?.occupancy_status ?? "",

    land_circle_rate: money(Number(valInputs?.land_circle_rate ?? 0)),
    // Tag name kept for the template; value is the engine's applied rate (uplift only if a rule fired).
    land_circle_rate_plus10: money(effectiveCircleRate),
    land_circle_rate_working: landCircleRateWorking,
    adopted_land_rate: money(Number(valInputs?.adopted_land_rate ?? 0)),

    glr_land_value: money(Number(valResults?.circle_land_value ?? 0)),
    glr_building_value: money(Number(valResults?.circle_building_value ?? 0)),
    glr_total: money(Number(valResults?.guideline_value ?? 0)),
    guideline_value: money(Number(valResults?.guideline_value ?? 0)),

    pmr_land_value: money(Number(valResults?.market_land_value ?? 0)),
    // All floors from the engine (G.F.+F.F. columns alone would drop a terrace/basement).
    pmr_building_value: money(
      snapshot?.result?.market?.buildingValue != null
        ? Number(snapshot.result.market.buildingValue)
        : Number(valResults?.market_gf_value ?? 0) + Number(valResults?.market_ff_value ?? 0)
    ),
    pmr_total: money(Number(valResults?.total_market_value ?? 0)),

    amenities_total: "0.00",
    services_total: money(Number(valResults?.market_services_value ?? 0)),

    fair_market_value: money(Number(valResults?.fair_market_value ?? 0)),
    realisable_value: money(Number(valResults?.realisable_value ?? 0)),
    distress_value: money(Number(valResults?.distress_value ?? 0)),

    fmv_in_words: numberToIndianWords(Number(valResults?.fair_market_value ?? 0)),
    realisable_in_words: numberToIndianWords(Number(valResults?.realisable_value ?? 0)),
    distress_in_words: numberToIndianWords(Number(valResults?.distress_value ?? 0)),

  }

  const photos = siteVisit?.photos ?? []

  const [keyPlanBuf, googleMapBuf, circleRateBuf, photo1, photo2, photo3, photo4, photo5] = await Promise.all([
    downloadByFileUrl("key_plan", documents.find((d) => d.document_type === "key_plan")?.file_url),
    downloadByFileUrl("google_map", documents.find((d) => d.document_type === "google_map")?.file_url),
    downloadByFileUrl("circle_rate_doc", documents.find((d) => d.document_type === "circle_rate_doc")?.file_url),
    downloadByFileUrl("photo_1", photos[0]?.file_url),
    downloadByFileUrl("photo_2", photos[1]?.file_url),
    downloadByFileUrl("photo_3", photos[2]?.file_url),
    downloadByFileUrl("photo_4", photos[3]?.file_url),
    downloadByFileUrl("photo_5", photos[4]?.file_url),
  ])

  const imageBuffers: Record<string, Buffer> = {
    key_plan: keyPlanBuf,
    google_map: googleMapBuf,
    circle_rate_doc: circleRateBuf,
    photo_1: photo1,
    photo_2: photo2,
    photo_3: photo3,
    photo_4: photo4,
    photo_5: photo5,
  }

  const imageModule = new ImageModule({
    centered: false,
    fileType: "docx",
    getImage: (_tagValue: unknown, tagName: string) => imageBuffers[tagName] ?? PLACEHOLDER_IMAGE,
    getSize: (_img: Buffer, _tagValue: unknown, tagName: string) => IMAGE_SIZES[tagName] ?? [400, 300],
  })

  const templatePath = path.join(process.cwd(), "public/templates/valuation_template_final_2.docx")
  const templateContent = fs.readFileSync(templatePath)
  const zip = new PizZip(templateContent)

  const doc = new Docxtemplater(zip, {
    modules: [imageModule],
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => "",
  })

  doc.render({
    ...templateData,
    key_plan: "1",
    google_map: "1",
    circle_rate_doc: "1",
    photo_1: "1",
    photo_2: "1",
    photo_3: "1",
    photo_4: "1",
    photo_5: "1",
  })

  return doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" })
}
