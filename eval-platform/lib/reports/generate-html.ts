import fs from "fs"
import path from "path"
import { prisma } from "@/lib/db/prisma"
import { resolveRealisablePct, resolveDistressPct } from "@/lib/valuation/percentages"

// ─── Exported helpers ────────────────────────────────────────────────────────

export function formatIndianCurrency(n: number | null | undefined): string {
  if (n == null) return "—"
  const rounded = Math.round(n)
  const abs = Math.abs(rounded)
  const str = abs.toString()
  let result: string
  const len = str.length
  if (len <= 3) {
    result = str
  } else {
    result = str.substring(len - 3)
    let rem = str.substring(0, len - 3)
    while (rem.length > 2) {
      result = rem.substring(rem.length - 2) + "," + result
      rem = rem.substring(0, rem.length - 2)
    }
    if (rem) result = rem + "," + result
  }
  return "Rs. " + (rounded < 0 ? "-" : "") + result + ".00"
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
]
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]

function twoW(n: number): string {
  if (n === 0) return ""
  if (n < 20) return ONES[n]
  return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "")
}

function threeW(n: number): string {
  if (n === 0) return ""
  if (n < 100) return twoW(n)
  return ONES[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + twoW(n % 100) : "")
}

export function numberToIndianWords(n: number | null | undefined): string {
  if (n == null) return ""
  const num = Math.round(Math.abs(n))
  if (num === 0) return "Rupees Zero Only"
  const parts: string[] = []
  let rem = num
  const crore = Math.floor(rem / 10000000); rem %= 10000000
  if (crore) parts.push(threeW(crore) + " Crore")
  const lakh = Math.floor(rem / 100000); rem %= 100000
  if (lakh) parts.push(twoW(lakh) + " Lakh")
  const thousand = Math.floor(rem / 1000); rem %= 1000
  if (thousand) parts.push(twoW(thousand) + " Thousand")
  if (rem) parts.push(threeW(rem))
  return "Rupees " + parts.join(" ") + " Only"
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—"
  const dt = new Date(d)
  return (
    String(dt.getDate()).padStart(2, "0") + "." +
    String(dt.getMonth() + 1).padStart(2, "0") + "." +
    dt.getFullYear()
  )
}

// ─── Private helpers ─────────────────────────────────────────────────────────

const IC = formatIndianCurrency

function v(x: string | number | null | undefined): string {
  return x == null || x === "" ? "—" : String(x)
}

function bv(x: boolean | null | undefined): string {
  return x == null ? "—" : x ? "Yes" : "No"
}

// 3-column item row: No. | Particulars | Details
function ir(no: string | number, label: string, value: string | number | null | undefined): string {
  return `<tr>
<td style="width:5%;padding:4px 8px;border:1px solid #bbb;text-align:center;font-size:11px;vertical-align:top;">${no}</td>
<td style="width:45%;padding:4px 8px;border:1px solid #bbb;font-size:11px;vertical-align:top;">${label}</td>
<td style="width:50%;padding:4px 8px;border:1px solid #bbb;font-size:11px;vertical-align:top;">${v(value)}</td>
</tr>`
}

// Full-width blue section header
function sh(title: string, cols = 3): string {
  return `<tr><td colspan="${cols}" style="background:#1e3a5f;color:#fff;padding:5px 8px;font-size:11px;font-weight:700;letter-spacing:.3px;">${title}</td></tr>`
}

// Section wrapper table
function secTable(rows: string): string {
  return `<table style="width:100%;border-collapse:collapse;margin-bottom:10px;">${rows}</table>`
}

// Letterhead + date line + HR (reused on every page)
function lhBlock(src: string, dateStr: string): string {
  return `<img src="${src}" style="width:100%;max-width:794px;display:block;margin-bottom:8px;" alt="Goel Consultants &amp; Engineers"/>
<div style="text-align:right;font-size:13px;margin-bottom:16px;">Date............${dateStr}</div>
<hr style="border:none;border-top:1.5px solid #000;margin:0 0 12px;"/>`
}

// Full page wrapper
function pg(num: number, content: string, src: string, dateStr: string, first = false): string {
  return `<div style="${first ? "" : "page-break-before:always;"}padding:16px 28px;min-height:980px;display:flex;flex-direction:column;box-sizing:border-box;">
${lhBlock(src, dateStr)}
<div style="flex:1;">${content}</div>
<div style="text-align:right;font-size:10px;color:#666;padding-top:6px;border-top:1px solid #ccc;margin-top:16px;">Page ${num} of 10</div>
</div>`
}

export interface PItem { description: string; value: number }

export function parseItems(json: unknown): PItem[] {
  if (!Array.isArray(json)) return []
  return json.flatMap((item) => {
    if (typeof item === "object" && item !== null) {
      const val = Number((item as Record<string, unknown>).value)
      const desc = String((item as Record<string, unknown>).description ?? "")
      if (!isNaN(val)) return [{ description: desc, value: val }]
    }
    return []
  })
}

// ─── Main export ─────────────────────────────────────────────────────────────

export async function generateHtmlReport(caseId: string): Promise<string> {
  // Read letterhead and embed as base64 for self-contained HTML
  let lhSrc = "/letterhead.jpg"
  try {
    const buf = fs.readFileSync(path.join(process.cwd(), "public", "letterhead.jpg"))
    lhSrc = "data:image/jpeg;base64," + buf.toString("base64")
  } catch {
    // fall back to relative path if file not found
  }

  const [c, docs, sv, fields, inputs, results] = await Promise.all([
    prisma.case.findUniqueOrThrow({ where: { id: caseId }, include: { firm: { include: { settings: true } } } }),
    prisma.document.findMany({ where: { case_id: caseId }, select: { document_type: true, file_name: true } }),
    prisma.siteVisit.findFirst({ where: { case_id: caseId } }),
    prisma.extractedField.findMany({ where: { case_id: caseId } }),
    prisma.valuationInput.findFirst({ where: { case_id: caseId }, orderBy: { created_at: "desc" } }),
    prisma.valuationResult.findFirst({ where: { case_id: caseId }, orderBy: { calculated_at: "desc" } }),
  ])

  const fm = new Map(fields.map((f) => [f.field_name, f.verified_value ?? f.field_value ?? ""]))
  const dateStr = formatDate(c.date_valuation)
  const extraItems = parseItems(inputs?.extra_items)
  const amenItems = parseItems(inputs?.amenities)
  const miscItems = parseItems(inputs?.miscellaneous)

  // ── Derived calculations ──────────────────────────────────────────────────
  const areaSqmt = c.area_sqmt ?? 0
  const gfPlinth = sv?.gf_plinth_sqmt ?? 0
  const ffPlinth = sv?.ff_plinth_sqmt ?? 0
  const yearBuilt = sv?.year_built ?? new Date().getFullYear()
  const age = new Date().getFullYear() - yearBuilt
  const futureLife = sv?.future_life_yrs ?? 60
  const gfRate = inputs?.gf_construction_rate ?? 0
  const ffRate = inputs?.ff_construction_rate ?? 0
  const floorsCount = sv?.floors_count ?? 1
  const hasFF = floorsCount >= 2

  const gfReplacement = gfPlinth * gfRate
  const gfDepPct = futureLife > 0 ? Math.min(((age / futureLife) * 0.667 * 100), 66.7) : 0
  const gfDep = gfReplacement * gfDepPct / 100
  const gfNet = Math.max(0, gfReplacement - gfDep)

  const ffReplacement = hasFF ? ffPlinth * ffRate : 0
  const ffDepPct = futureLife > 0 ? Math.min(((age / futureLife) * 0.667 * 100), 66.7) : 0
  const ffDep = ffReplacement * ffDepPct / 100
  const ffNet = Math.max(0, ffReplacement - ffDep)

  const bwValue = inputs?.boundary_wall_value ?? 0
  const extraTotal = extraItems.reduce((s, i) => s + i.value, 0)
  const amenTotal = amenItems.reduce((s, i) => s + i.value, 0)
  const miscTotal = miscItems.reduce((s, i) => s + i.value, 0)

  // Use stored results if available, otherwise compute from inputs
  const fmv = results?.fair_market_value ?? 0
  const realisablePct = resolveRealisablePct(inputs, c.firm.settings)
  const distressPct = resolveDistressPct(inputs, c.firm.settings)
  const realisable = results?.realisable_value ?? fmv * realisablePct
  const distress = results?.distress_value ?? fmv * distressPct
  const guidelineVal = results?.guideline_value ?? 0
  const totalMarket = results?.total_market_value ?? 0
  const mktLand = results?.market_land_value ?? (areaSqmt * (inputs?.adopted_land_rate ?? 0))

  // Doc list
  const DOC_LABELS: Record<string, string> = {
    sale_deed: "Sale Deed",
    agreement_to_sale: "Agreement to Sale",
    map_certificate_written: "Map Certificate (Written)",
    map_certificate_digital: "Map Certificate (Digital)",
    approved_map_drawing: "Approved Map Drawing",
    site_visit_photos: "Site Visit Photos",
    nec: "Non-Encumbrance Certificate",
    bank_letter: "Bank Letter",
    other: "Other",
  }
  const docList = docs.length
    ? docs.map((d) => DOC_LABELS[d.document_type] ?? d.document_type).join(", ")
    : "—"

  const ownerNames = c.owner_names.join(" & ") || "—"
  const ownerFathers = c.owner_fathers.join(" & ") || "—"
  const purchaserNames = c.purchaser_names.join(" & ")
  const purchaserFathers = c.purchaser_fathers.join(" & ")
  const isThirdParty = c.ownership_situation === "third_party_purchase"

  // ── PAGE 1 — Section I General (items 1-12) ──────────────────────────────
  const page1 = pg(1,
    secTable([
      sh("SECTION I — GENERAL"),
      ir(1, "Purpose of Valuation", v(c.purpose_of_val)),
      ir(2, "Name of Bank / Applicant", v(c.bank_name)),
      ir(3, "Branch of Bank", v(c.bank_branch)),
      ir(4, "Bank Reference No.", v(c.bank_ref_number)),
      ir(5, "Date of Receipt of Documents", formatDate(c.date_received)),
      ir(6, "Date of Site Inspection", formatDate(c.date_inspection)),
      ir(7, "Date of Valuation", formatDate(c.date_valuation)),
      ir(8, "Date of Submission", formatDate(c.date_submitted)),
      ir(9, "Documents Received", docList),
      ir(10, "Name(s) of Owner / Mortgagor", ownerNames),
      ir(11, "Father's Name of Owner", ownerFathers),
      ir(12, "Permanent Address of Owner", v(c.owner_address)),
    ].join("")),
    lhSrc, dateStr, true)

  // ── PAGE 2 — Section I continued (13-19) + Section II ────────────────────
  const page2 = pg(2,
    secTable([
      sh("SECTION I — GENERAL (continued)"),
      ir(13, "Name(s) of Proposed Purchaser(s)", isThirdParty ? v(purchaserNames) : "N/A — Present Owner Case"),
      ir(14, "Father's Name of Purchaser", isThirdParty ? v(purchaserFathers) : "N/A"),
      ir(15, "Permanent Address of Purchaser", isThirdParty ? v(c.purchaser_address) : "N/A"),
      ir(16, "Mobile No. of Purchaser", isThirdParty ? v(c.purchaser_mobile) : "N/A"),
      ir(17, "Full Address / Location of Property", v(c.property_address)),
      ir(18, "Plot No. / Survey No. | Colony / Scheme | Tehsil | District | State",
        [c.plot_number, c.colony_name, c.tehsil, c.district, c.state].filter(Boolean).join(" | ")),
      ir("19a", "Area / Extent as per Deed",
        c.area_sqmt ? `${c.area_sqmt} Sq. Mt. (${v(c.area_unit)})` : "—"),
      ir("19b", "GPS Coordinates",
        sv?.gps_lat && sv?.gps_lng
          ? `${sv.gps_lat}°N, ${sv.gps_lng}°E  (±${v(sv.gps_accuracy_m)} m)`
          : "—"),
      ir("19c", "Boundaries as per Sale Deed  (N / S / E / W)",
        [fm.get("boundary_north"), fm.get("boundary_south"), fm.get("boundary_east"), fm.get("boundary_west")]
          .map((x, i) => ["N", "S", "E", "W"][i] + ": " + (x || "—")).join("  |  ")),
      ir("19d", "Boundaries as per Site Visit  (N / S / E / W)",
        [sv?.boundary_north, sv?.boundary_south, sv?.boundary_east, sv?.boundary_west]
          .map((x, i) => ["N", "S", "E", "W"][i] + ": " + v(x)).join("  |  ")),
      ir("19e", "Dimensions as per Site  (N / S / E / W in metres)",
        [sv?.dim_north_m, sv?.dim_south_m, sv?.dim_east_m, sv?.dim_west_m]
          .map((x, i) => ["N", "S", "E", "W"][i] + ": " + v(x)).join("  |  ")),
      ir("19f", "Dimensions Match Deed", bv(sv?.dimensions_match)),
      ir("19g", "Occupancy Status", v(sv?.occupancy_status)),
    ].join("")) +

    `<div style="height:8px;"></div>` +

    secTable([
      sh("SECTION II — CHARACTERISTICS OF SITE"),
      ir(1, "Type of Locality", v(sv?.locality_type)),
      ir(2, "Surrounding Land Use", v(sv?.surrounding_use)),
      ir(3, "Flooding / Waterlogging Risk", bv(sv?.flooding_risk)),
      ir(4, "Distance to Civic Amenities (km)", v(sv?.civic_distance_km)),
      ir(5, "Level of Land", v(sv?.land_level)),
      ir(6, "Shape of Plot", v(sv?.plot_shape)),
      ir(7, "Road Access Available", bv(sv?.road_available)),
      ir(8, "Type of Road", v(sv?.road_type)),
      ir(9, "Road Width Greater than 20 ft", bv(sv?.road_width_over20ft)),
      ir(10, "Is Plot Landlocked", bv(sv?.is_landlocked)),
      ir(11, "Water Supply Available", bv(sv?.water_available)),
      ir(12, "Sewerage Connection", bv(sv?.sewerage_available)),
      ir(13, "Electricity / Power Supply", bv(sv?.power_available)),
      ir(14, "Corner Plot", bv(sv?.is_corner_plot)),
      ir(15, "Occupancy Status", v(sv?.occupancy_status)),
      ir(16, "Building Type", v(sv?.building_type)),
      ir(17, "Additional Remarks / Field Notes",
        sv?.field_notes ? sv.field_notes.substring(0, 200) + (sv.field_notes.length > 200 ? "…" : "") : "—"),
    ].join("")),
    lhSrc, dateStr)

  // ── PAGE 3 — Section III Circle Rate + Section IV Part A Land ────────────
  const circLand = areaSqmt * (inputs?.land_circle_rate ?? 0)
  const circBldg = gfPlinth * (inputs?.construction_circle_rate ?? 0) +
    ffPlinth * (inputs?.construction_circle_rate ?? 0) * 0.9
  const circBoundary = bwValue
  const circTotal = circLand + circBldg + circBoundary

  const marketLand = areaSqmt * (inputs?.adopted_land_rate ?? 0)

  const page3 = pg(3,
    `<table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
      ${sh("SECTION III — CIRCLE RATE / GUIDELINE VALUATION", 4)}
      <tr style="background:#f5f5f5;">
        <th style="padding:5px 8px;border:1px solid #bbb;font-size:11px;width:5%;text-align:center;">Sr.</th>
        <th style="padding:5px 8px;border:1px solid #bbb;font-size:11px;width:40%;">Particulars</th>
        <th style="padding:5px 8px;border:1px solid #bbb;font-size:11px;width:30%;">Calculation</th>
        <th style="padding:5px 8px;border:1px solid #bbb;font-size:11px;width:25%;text-align:right;">Amount</th>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">1</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Land Value at Circle Rate</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${areaSqmt} Sq.Mt. × ${IC(inputs?.land_circle_rate)}/Sq.Mt.</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(circLand)}</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">2</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Building Value at Circle Rate (GF)</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${gfPlinth} Sq.Mt. × ${IC(inputs?.construction_circle_rate)}/Sq.Mt.</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(gfPlinth * (inputs?.construction_circle_rate ?? 0))}</td>
      </tr>
      ${hasFF ? `<tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">3</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Building Value at Circle Rate (FF — 90%)</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${ffPlinth} Sq.Mt. × ${IC(inputs?.construction_circle_rate)} × 0.90</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(ffPlinth * (inputs?.construction_circle_rate ?? 0) * 0.9)}</td>
      </tr>` : ""}
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">${hasFF ? 4 : 3}</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Boundary Wall / Extra (Circle)</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">As assessed</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(circBoundary)}</td>
      </tr>
      <tr style="font-weight:700;background:#e8f0fe;">
        <td colspan="3" style="padding:5px 8px;border:1px solid #bbb;font-size:11px;">Total Guideline Value (Circle Rate Method)</td>
        <td style="padding:5px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(circTotal)}</td>
      </tr>
      <tr>
        <td colspan="4" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">
          Circle Rate Reference: ${v(inputs?.circle_rate_ref)}
        </td>
      </tr>
    </table>

    <div style="height:8px;"></div>

    <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
      ${sh("SECTION IV — VALUATION", 4)}
      ${sh("Part A — Land Valuation", 4)}
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">1</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Area / Extent of Land</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${areaSqmt} Sq. Mt. (${v(c.area_unit)})</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">2</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Adopted Market Land Rate per Sq. Mt.</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${IC(inputs?.adopted_land_rate)}</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">3</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Market Rate Basis / Comparable Reference</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(inputs?.market_rate_basis)}</td>
      </tr>
      <tr style="font-weight:700;background:#e8f0fe;">
        <td colspan="3" style="padding:5px 8px;border:1px solid #bbb;font-size:11px;">Market Value of Land  (${areaSqmt} × ${IC(inputs?.adopted_land_rate)})</td>
        <td style="padding:5px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(marketLand)}</td>
      </tr>
    </table>`,
    lhSrc, dateStr)

  // ── PAGE 4 — Section IV Part B Building + Section V Specs ────────────────
  const page4 = pg(4,
    `<table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
      ${sh("SECTION IV — Part B — Building Valuation", 4)}
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;width:5%;">1</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;width:40%;">Building Type</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(sv?.building_type)}</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">2</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Construction Type</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(sv?.construction_type)}</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">3</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Year of Construction</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(sv?.year_built)}</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">4</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Age of Building</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${age} years</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">5</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Estimated Future Life</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${futureLife} years</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">6</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Number of Floors</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(sv?.floors_count)}</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">7</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Condition — Exterior / Interior</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(sv?.condition_exterior)} / ${v(sv?.condition_interior)}</td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">8</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">GF Plinth Area / Height</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(gfPlinth)} Sq. Mt. / ${v(sv?.gf_height_m)} m</td>
      </tr>
      ${hasFF ? `<tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">9</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">FF Plinth Area / Height</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(ffPlinth)} Sq. Mt. / ${v(sv?.ff_height_m)} m</td>
      </tr>` : ""}
      <tr>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">${hasFF ? 10 : 9}</td>
        <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Construction Class</td>
        <td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${v(inputs?.construction_class)}</td>
      </tr>
    </table>

    <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
      ${sh("SECTION V — FLOOR-WISE SPECIFICATIONS", 4)}
      <tr style="background:#f5f5f5;">
        <th style="padding:5px 8px;border:1px solid #bbb;font-size:11px;width:5%;text-align:center;">Sr.</th>
        <th style="padding:5px 8px;border:1px solid #bbb;font-size:11px;width:40%;">Particulars</th>
        <th style="padding:5px 8px;border:1px solid #bbb;font-size:11px;width:27.5%;">Ground Floor</th>
        <th style="padding:5px 8px;border:1px solid #bbb;font-size:11px;width:27.5%;">First Floor</th>
      </tr>
      ${[
        ["1", "Foundation / Plinth", "As per inspection", hasFF ? "As per inspection" : "—"],
        ["2", "Super Structure / Frame", sv?.construction_type ?? "—", hasFF ? sv?.construction_type ?? "—" : "—"],
        ["3", "Roof", "RCC Slab", hasFF ? "RCC Slab" : "—"],
        ["4", "External Walls", "Brick Masonry", hasFF ? "Brick Masonry" : "—"],
        ["5", "Internal Walls / Partitions", "Brick Masonry", hasFF ? "Brick Masonry" : "—"],
        ["6", "Flooring", "As per inspection", hasFF ? "As per inspection" : "—"],
        ["7", "Doors &amp; Windows", "As per inspection", hasFF ? "As per inspection" : "—"],
        ["8", "External Finishing", "Cement Plaster", hasFF ? "Cement Plaster" : "—"],
        ["9", "Internal Finishing", "Plaster / Paint", hasFF ? "Plaster / Paint" : "—"],
        ["10", "Staircase", hasFF ? "RCC" : "—", hasFF ? "RCC" : "—"],
      ].map(([n, p, gf, ff]) =>
        `<tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;">${n}</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${p}</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${gf}</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${ff}</td></tr>`
      ).join("")}
    </table>`,
    lhSrc, dateStr)

  // ── PAGE 5 — Sections VI–IX ───────────────────────────────────────────────
  const page5 = pg(5,
    secTable([
      sh("SECTION VI — COMPOUND WALL / BOUNDARY WALL"),
      ir(1, "Boundary Wall Description", v(inputs?.boundary_wall_desc ?? "As assessed")),
      ir(2, "Value of Boundary Wall", IC(bwValue)),
    ].join("")) +

    `<div style="height:6px;"></div>` +

    secTable([
      sh("SECTION VII — ELECTRICAL INSTALLATION"),
      ir(1, "Wiring Type", v(sv?.wiring_type)),
      ir(2, "Fittings Class", v(sv?.fittings_class)),
    ].join("")) +

    `<div style="height:6px;"></div>` +

    secTable([
      sh("SECTION VIII — PLUMBING INSTALLATION"),
      ir(1, "Number of WC / Toilets", v(sv?.wc_count)),
      ir(2, "Number of Washbasins", v(sv?.washbasin_count)),
      ir(3, "Water Pump", bv(sv?.water_pump)),
    ].join("")) +

    `<div style="height:6px;"></div>` +

    `<table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
      ${sh("SECTION IX — DETAILS OF VALUATION", 6)}
      <tr style="background:#f5f5f5;">
        <th style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">Floor</th>
        <th style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">Plinth Area (Sq.Mt.)</th>
        <th style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">Rate/Sq.Mt.</th>
        <th style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">Replacement Value</th>
        <th style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">Dep. (${gfDepPct.toFixed(1)}%)</th>
        <th style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">Net Value</th>
      </tr>
      <tr>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">Ground Floor</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${gfPlinth}</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(gfRate)}</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(gfReplacement)}</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(gfDep)}</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(gfNet)}</td>
      </tr>
      ${hasFF ? `<tr>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">First Floor</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${ffPlinth}</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(ffRate)}</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(ffReplacement)}</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(ffDep)}</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(ffNet)}</td>
      </tr>` : ""}
      <tr style="font-weight:700;background:#e8f0fe;">
        <td colspan="5" style="padding:4px 6px;border:1px solid #bbb;font-size:10px;">Total Building Value (after depreciation)</td>
        <td style="padding:4px 6px;border:1px solid #bbb;font-size:10px;text-align:right;">${IC(gfNet + ffNet)}</td>
      </tr>
    </table>`,
    lhSrc, dateStr)

  // ── PAGE 6 — Sections X-XIII + Abstract + Summary ─────────────────────────
  const lineItemsHtml = (label: string, items: PItem[]) => `
    <table style="width:100%;border-collapse:collapse;margin-bottom:6px;">
      ${sh(label, 3)}
      ${items.length === 0
        ? `<tr><td colspan="3" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;color:#888;">No items.</td></tr>`
        : items.map((item, i) => `<tr>
            <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:center;width:5%;">${i + 1}</td>
            <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;width:65%;">${v(item.description)}</td>
            <td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(item.value)}</td>
          </tr>`).join("")}
      ${items.length > 0 ? `<tr style="font-weight:700;"><td colspan="2" style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Total</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(items.reduce((s, i) => s + i.value, 0))}</td></tr>` : ""}
    </table>`

  const page6 = pg(6,
    lineItemsHtml("SECTION X — EXTRA ITEMS", extraItems) +
    lineItemsHtml("SECTION XI — AMENITIES", amenItems) +
    lineItemsHtml("SECTION XII — MISCELLANEOUS", miscItems) +

    `<table style="width:100%;border-collapse:collapse;margin-bottom:6px;">
      ${sh("SECTION XIII — SERVICES", 2)}
      <tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;width:50%;">Water Supply</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${bv(sv?.water_available)}</td></tr>
      <tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Sewerage</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${bv(sv?.sewerage_available)}</td></tr>
      <tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Electricity</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${bv(sv?.power_available)}</td></tr>
    </table>` +

    `<table style="width:100%;border-collapse:collapse;margin-bottom:6px;">
      ${sh("TOTAL ABSTRACT OF ENTIRE PROPERTY", 2)}
      <tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;width:65%;">A. Market Value of Land</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(mktLand)}</td></tr>
      <tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">B. Value of Building (GF, after depreciation)</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(gfNet)}</td></tr>
      ${hasFF ? `<tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">C. Value of Building (FF, after depreciation)</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(ffNet)}</td></tr>` : ""}
      <tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${hasFF ? "D" : "C"}. Boundary Wall</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(bwValue)}</td></tr>
      ${extraTotal > 0 ? `<tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">${hasFF ? "E" : "D"}. Extra Items</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(extraTotal)}</td></tr>` : ""}
      ${amenTotal > 0 ? `<tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Amenities</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(amenTotal)}</td></tr>` : ""}
      ${miscTotal > 0 ? `<tr><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;">Miscellaneous</td><td style="padding:4px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(miscTotal)}</td></tr>` : ""}
      <tr style="font-weight:700;background:#e8f0fe;"><td style="padding:5px 8px;border:1px solid #bbb;font-size:11px;">TOTAL MARKET VALUE</td><td style="padding:5px 8px;border:1px solid #bbb;font-size:11px;text-align:right;">${IC(totalMarket)}</td></tr>
    </table>` +

    `<table style="width:100%;border-collapse:collapse;">
      ${sh("SUMMARY OF VALUATION", 2)}
      <tr><td style="padding:5px 8px;border:1px solid #bbb;font-size:12px;font-weight:600;width:65%;">1. Guideline Value (Circle Rate Method)</td><td style="padding:5px 8px;border:1px solid #bbb;font-size:12px;text-align:right;">${IC(guidelineVal)}</td></tr>
      <tr><td style="padding:5px 8px;border:1px solid #bbb;font-size:12px;font-weight:600;">2. Total Market Value</td><td style="padding:5px 8px;border:1px solid #bbb;font-size:12px;text-align:right;">${IC(totalMarket)}</td></tr>
      <tr style="background:#fff8e1;"><td style="padding:6px 8px;border:2px solid #1e3a5f;font-size:13px;font-weight:700;">3. Fair Market Value (FMV)</td><td style="padding:6px 8px;border:2px solid #1e3a5f;font-size:13px;font-weight:700;text-align:right;">${IC(fmv)}</td></tr>
      <tr><td style="padding:5px 8px;border:1px solid #bbb;font-size:12px;font-weight:600;">4. Realisable Value (${Math.round(realisablePct * 100)}% of FMV)</td><td style="padding:5px 8px;border:1px solid #bbb;font-size:12px;text-align:right;">${IC(realisable)}</td></tr>
      <tr><td style="padding:5px 8px;border:1px solid #bbb;font-size:12px;font-weight:600;">5. Distress Value (${Math.round(distressPct * 100)}% of FMV)</td><td style="padding:5px 8px;border:1px solid #bbb;font-size:12px;text-align:right;">${IC(distress)}</td></tr>
    </table>`,
    lhSrc, dateStr)

  // ── PAGE 7 — Opinion + Signatures ────────────────────────────────────────
  const page7 = pg(7,
    `<p style="font-size:12px;font-weight:700;margin:0 0 8px;">OPINION OF VALUE</p>
    <p style="font-size:12px;margin:0 0 12px;line-height:1.7;">
      On the basis of documents, site inspection and enquiry, it is my considered opinion that the
      <strong>Fair Market Value</strong> of the above-mentioned property situated at
      <em>${v(c.property_address)}</em>, as on the date of valuation
      (<strong>${formatDate(c.date_valuation)}</strong>), is as follows:
    </p>

    <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
      <tr style="background:#1e3a5f;color:#fff;">
        <th style="padding:7px 10px;font-size:12px;text-align:left;">Valuation</th>
        <th style="padding:7px 10px;font-size:12px;text-align:right;">Amount</th>
        <th style="padding:7px 10px;font-size:12px;text-align:left;">Amount in Words</th>
      </tr>
      <tr style="background:#fff8e1;">
        <td style="padding:7px 10px;border:1px solid #bbb;font-size:12px;font-weight:700;">Fair Market Value</td>
        <td style="padding:7px 10px;border:1px solid #bbb;font-size:13px;font-weight:700;text-align:right;">${IC(fmv)}</td>
        <td style="padding:7px 10px;border:1px solid #bbb;font-size:11px;">${numberToIndianWords(fmv)}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:12px;">Realisable Value (90%)</td>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:12px;text-align:right;">${IC(realisable)}</td>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:11px;">${numberToIndianWords(realisable)}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:12px;">Distress Value (75%)</td>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:12px;text-align:right;">${IC(distress)}</td>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:11px;">${numberToIndianWords(distress)}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:12px;">Guideline Value (Circle Rate)</td>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:12px;text-align:right;">${IC(guidelineVal)}</td>
        <td style="padding:6px 10px;border:1px solid #bbb;font-size:11px;">${numberToIndianWords(guidelineVal)}</td>
      </tr>
    </table>

    <p style="font-size:11px;margin:0 0 24px;line-height:1.7;">
      This valuation has been made for the purpose of <strong>${v(c.purpose_of_val)}</strong> only
      and should not be used for any other purpose without the prior written consent of the undersigned.
      The value is subject to change depending on the market conditions prevailing at the time of
      actual transaction.
    </p>

    <table style="width:100%;border-collapse:collapse;margin-top:24px;">
      <tr>
        <td style="width:50%;padding:0 16px 0 0;vertical-align:top;">
          <p style="font-size:11px;margin:0 0 60px;"><strong>For ${v(c.firm.name)}</strong></p>
          <div style="border-top:1px solid #555;width:200px;padding-top:4px;">
            <p style="font-size:11px;margin:2px 0;font-weight:700;">${v(c.firm.valuer_name)}</p>
            <p style="font-size:10px;margin:1px 0;">${v(c.firm.valuer_designation)}</p>
            <p style="font-size:10px;margin:1px 0;">Reg. No.: ${v(c.firm.valuer_reg_no)}</p>
            ${c.firm.ibbi_reg_no ? `<p style="font-size:10px;margin:1px 0;">IBBI Reg.: ${c.firm.ibbi_reg_no}</p>` : ""}
            ${c.firm.fiv_reg_no ? `<p style="font-size:10px;margin:1px 0;">FIV Reg.: ${c.firm.fiv_reg_no}</p>` : ""}
            <p style="font-size:10px;margin:4px 0 0;">Date: ${formatDate(c.date_valuation)}</p>
          </div>
        </td>
        <td style="width:50%;padding:0 0 0 16px;vertical-align:top;">
          <p style="font-size:11px;margin:0 0 60px;">Verified &amp; Accepted by</p>
          <div style="border-top:1px solid #555;width:200px;padding-top:4px;">
            <p style="font-size:11px;margin:2px 0;font-weight:700;">Branch Manager</p>
            <p style="font-size:10px;margin:1px 0;">${v(c.bank_name)}</p>
            <p style="font-size:10px;margin:1px 0;">${v(c.bank_branch)}</p>
            <p style="font-size:10px;margin:4px 0 0;">Date: _______________</p>
          </div>
        </td>
      </tr>
    </table>`,
    lhSrc, dateStr)

  // ── PAGE 8 — Declaration-cum-Undertaking ────────────────────────────────
  const page8 = pg(8,
    `<p style="font-size:13px;font-weight:700;text-align:center;margin:0 0 12px;text-decoration:underline;">
      DECLARATION-CUM-UNDERTAKING
    </p>
    <p style="font-size:11px;margin:0 0 10px;line-height:1.7;">
      I / We, <strong>${v(c.firm.valuer_name)}</strong>, Registered Valuer under the Insolvency and
      Bankruptcy Board of India (Valuation Professionals) Regulations, 2017 (Reg. No.:
      <strong>${v(c.firm.ibbi_reg_no)}</strong>), having been approached by
      <strong>${v(c.bank_name)}, ${v(c.bank_branch)}</strong>, to carry out the valuation of the
      property at <em>${v(c.property_address)}</em>, do hereby declare and undertake as follows:
    </p>
    <ol style="font-size:11px;line-height:1.9;padding-left:20px;margin:0 0 12px;">
      <li>I/We have personally inspected the property on ${formatDate(c.date_inspection)}.</li>
      <li>The valuation is based on my/our independent assessment and is not influenced by any external pressure or personal interest.</li>
      <li>I/We have no direct or indirect interest in the property being valued.</li>
      <li>The information given in this report is true and correct to the best of my/our knowledge and belief.</li>
      <li>The valuation has been made in accordance with the recognised standards of the valuation profession and the applicable rules and regulations.</li>
      <li>I/We have not been convicted of any offence under any law for the time being in force.</li>
      <li>I/We confirm that the Fair Market Value stated herein is my/our honest professional opinion based on the facts available and enquiries made.</li>
      <li>I/We understand that any misrepresentation or false statement in this report may entail civil or criminal liability.</li>
      <li>This report is prepared exclusively for the use of <strong>${v(c.bank_name)}</strong> for the purpose of <strong>${v(c.purpose_of_val)}</strong> and shall not be used for any other purpose.</li>
    </ol>
    <div style="margin-top:40px;">
      <p style="font-size:11px;margin:0 0 60px;">Place: ${v(c.firm.city)}  &nbsp;&nbsp;&nbsp;  Date: ${formatDate(c.date_valuation)}</p>
      <div style="border-top:1px solid #555;width:220px;padding-top:4px;">
        <p style="font-size:11px;font-weight:700;margin:2px 0;">${v(c.firm.valuer_name)}</p>
        <p style="font-size:10px;margin:1px 0;">${v(c.firm.valuer_designation)}</p>
        <p style="font-size:10px;margin:1px 0;">Reg. No.: ${v(c.firm.valuer_reg_no)}</p>
        <p style="font-size:10px;margin:1px 0;">${v(c.firm.name)}</p>
        <p style="font-size:10px;margin:1px 0;">${v(c.firm.address)}</p>
      </div>
    </div>`,
    lhSrc, dateStr)

  // ── PAGE 9 — Model Code of Conduct (Format F) ────────────────────────────
  const page9 = pg(9,
    `<p style="font-size:13px;font-weight:700;text-align:center;margin:0 0 4px;text-decoration:underline;">
      MODEL CODE OF CONDUCT FOR REGISTERED VALUERS
    </p>
    <p style="font-size:11px;text-align:center;margin:0 0 12px;font-style:italic;">
      (As per IBBI (Valuation Professionals) Regulations, 2017 — Format F)
    </p>
    <p style="font-size:11px;margin:0 0 10px;line-height:1.7;">
      I, <strong>${v(c.firm.valuer_name)}</strong>, Registered Valuer (Reg. No.: <strong>${v(c.firm.ibbi_reg_no)}</strong>),
      having provided this Valuation Report, do hereby confirm compliance with the Model Code of Conduct as prescribed.
    </p>
    <ol style="font-size:11px;line-height:1.9;padding-left:20px;margin:0 0 12px;">
      <li><strong>Independence:</strong> I/We have conducted this valuation independently and impartially.</li>
      <li><strong>Competence:</strong> I/We have the requisite qualifications and experience to carry out this valuation.</li>
      <li><strong>Integrity:</strong> I/We have provided a true and fair opinion of value.</li>
      <li><strong>Confidentiality:</strong> All information obtained during the course of this valuation shall be kept confidential.</li>
      <li><strong>Conflict of Interest:</strong> I/We have no conflict of interest with any party to this transaction.</li>
      <li><strong>Professional Standards:</strong> The valuation has been carried out in accordance with internationally accepted valuation standards and applicable Indian regulations.</li>
      <li><strong>Disclosure:</strong> All material information affecting the value has been disclosed in this report.</li>
      <li><strong>Liability:</strong> I/We accept professional liability for this report within the scope defined herein.</li>
    </ol>
    <div style="margin-top:32px;">
      <p style="font-size:11px;margin:0 0 60px;">Place: ${v(c.firm.city)}  &nbsp;&nbsp;&nbsp;  Date: ${formatDate(c.date_valuation)}</p>
      <div style="border-top:1px solid #555;width:220px;padding-top:4px;">
        <p style="font-size:11px;font-weight:700;margin:2px 0;">${v(c.firm.valuer_name)}</p>
        <p style="font-size:10px;margin:1px 0;">IBBI Reg. No.: ${v(c.firm.ibbi_reg_no)}</p>
        ${c.firm.fiv_reg_no ? `<p style="font-size:10px;margin:1px 0;">FIV Reg. No.: ${c.firm.fiv_reg_no}</p>` : ""}
        <p style="font-size:10px;margin:1px 0;">${v(c.firm.name)}</p>
      </div>
    </div>`,
    lhSrc, dateStr)

  // ── PAGE 10 — Attachments Cover ───────────────────────────────────────────
  const page10 = pg(10,
    `<p style="font-size:13px;font-weight:700;text-align:center;margin:0 0 12px;text-decoration:underline;">
      ATTACHMENTS
    </p>
    <p style="font-size:11px;margin:0 0 10px;">
      The following documents have been received and reviewed for the preparation of this valuation report:
    </p>
    ${secTable([
      sh("LIST OF DOCUMENTS"),
      ...docs.map((d, i) =>
        ir(i + 1, DOC_LABELS[d.document_type] ?? d.document_type, d.file_name)
      ),
      ...(docs.length === 0 ? [ir("—", "No documents on record", "—")] : []),
    ].join(""))}
    <p style="font-size:11px;margin:12px 0 0;line-height:1.7;">
      Photographs taken during site inspection on ${formatDate(c.date_inspection)} are attached herewith.
      GPS coordinates recorded at the time of inspection: ${sv?.gps_lat && sv?.gps_lng
        ? `${sv.gps_lat}°N, ${sv.gps_lng}°E (±${v(sv.gps_accuracy_m)} m)`
        : "Not recorded"}.
    </p>`,
    lhSrc, dateStr)

  // ── Assemble HTML document ────────────────────────────────────────────────
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Valuation Report — ${c.case_number}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #1a1a1a; background: #fff; }
  @media print {
    .page { page-break-inside: avoid; }
    body { background: #fff; }
  }
</style>
</head>
<body>
${page1}
${page2}
${page3}
${page4}
${page5}
${page6}
${page7}
${page8}
${page9}
${page10}
</body>
</html>`
}
