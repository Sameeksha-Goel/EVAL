// The response shape is enforced by EXTRACTION_SCHEMA (structured outputs) in lib/ai/extract.ts.
const BASE_INSTRUCTION = `Extract the requested fields from this document.
Return a JSON object {"fields": [...]} with one element per requested field, in the order listed.
Each element has:
- field_name: the snake_case identifier exactly as listed below
- field_label: a short human-readable label
- confidence_reason: written FIRST. One to three sentences. Quote the original wording/figure you relied on, and do any conversion, addition, or conflict resolution here.
- field_value: the final value as a string, or null if not present in the document. It MUST match the conclusion of confidence_reason exactly (same number, same formatting choices).
- confidence: "high" | "medium" | "low" | "unreadable"
- confidence_score: 0.0 to 1.0
- source_page: the PDF page number (1 = first page of the file, not the number printed on the paper), or null
If a field is present but illegible, set confidence to "unreadable" and field_value to null.
If a field is genuinely not in the document, set field_value to null and say so in confidence_reason.

SOURCE PRIORITY:
- Prefer the typed/printed body text of the document over handwritten annotations, margin notes, and sketch maps. Use handwriting only when the typed text does not give the value, and mention any conflict in confidence_reason.
- Numbers written at the top of stamp papers or in margins are often registration or file numbers added later — do not treat them as stamp serial numbers.

TRANSLITERATION RULES (apply to every field):
- Always transliterate Hindi/Devanagari text into English Roman script.
- For names: extract ONLY the person's name — do not include their address, father's name, or any other qualifier.
- For addresses: extract ONLY the address portion — do not include any person's name.
- Names and addresses are separate fields — never mix them.

AREA AND UNIT RULES:
- When a field asks for square meters and the document uses another unit, CONVERT it. Do not leave the field empty just because the unit differs.
- Conversions: 1 acre = 4046.856 sqm; 1 hectare = 10000 sqm; 1 sq yard (gaj) = 0.836127 sqm; 1 sq ft = 0.092903 sqm.
- For local units whose size varies by region (bigha, biswa, etc.), convert only if the document states the conversion; otherwise return null and quote the original area in confidence_reason.
- Always quote the original area and unit in confidence_reason, e.g. "0.50 acre (0.20 + 0.30) x 4046.856".
- Round converted values to 2 decimal places.`

const CLOSING = `
IMPORTANT: Transliterate all Hindi/Devanagari text to English Roman script in your response. Return numbers as plain digits without commas or currency symbols (Indian-format 9,00,000 becomes 900000). Return dates as DD/MM/YYYY.`

const SALE_DEED_PROMPT = `${BASE_INSTRUCTION}

This is a Hindi property sale deed (Vikray Patra / Bainama). Older deeds use physical non-judicial stamp paper instead of e-stamps, and may describe agricultural land by khata/khasra number in acres.

MULTIPLE DEEDS IN ONE FILE:
The file may contain more than one sale deed (each usually starts with a new stamp paper and the heading "Bainama"), and may also contain unrelated pages such as an old valuation report. Use only the sale deeds as the source; ignore other documents except to note conflicts.
If there are several deeds:
- Names, khasra numbers, registration numbers, dates: list every deed's value joined with " & ", in the order the deeds appear. If the value is identical in every deed (e.g. the same buyer), give it once — never repeat it.
- Areas and rupee amounts (area_sqmt, sale_consideration, market_value, stamp_duty_amount): return the TOTAL across all deeds, and give the per-deed breakdown in confidence_reason.
- If deeds differ on a single-valued field (e.g. tehsil), use the common value or list both.

Extract these fields:

- e_stamp_cert_no: E-stamp certificate number. If the deed is on physical non-judicial stamp paper, return the stamp paper serial numbers instead (e.g. "Stamp paper 01AB 123456, 01AB 123457") and note in confidence_reason that it is physical stamp paper.
- e_stamp_date: Date on the e-stamp or stamp paper seal (DD/MM/YYYY)
- seller_names: Full names of sellers only. Do not include father names or addresses. Multiple sellers separated by &. If a seller acts through a power-of-attorney holder (mukhtar-e-aam), put the owner's name in field_value followed by "(through POA holder <name>)" — e.g. "Ram Prasad (through POA holder Mohan Lal)" — not the POA holder alone.
- seller_fathers: Father names of sellers only. Format: S/O [father name]. Multiple separated by &
- seller_address: Residential address of sellers only. No names.
- buyer_names: Full names of buyers/purchasers only. Do not include father names or addresses. Multiple buyers separated by &
- buyer_fathers: Father names of buyers only
- buyer_address: Residential address of buyers only. No names.
- plot_number: Plot number, or khasra number(s) for agricultural land (e.g. "Khasra 101/2, 102/1"). If only part of a khasra is sold, add "(part)".
- khata_number: Khata / khatauni account number(s), if stated
- village: Village (gram / mauza) name, if stated
- area_sqmt: Total area sold, in square meters — number only. Convert from acres/hectares/sq yards per the unit rules.
- colony_name: Colony, scheme, or society name. Null for agricultural land in a village with no colony.
- tehsil: Tehsil name
- district: District name
- boundary_north: Northern boundary (chauhaddi) exactly as the deed's written text states it. Null if the deed's text does not state it. Never take it from a site sketch, photo, or another document.
- boundary_south: Southern boundary — same rule as boundary_north
- boundary_east: Eastern boundary — same rule as boundary_north
- boundary_west: Western boundary — same rule as boundary_north
- circle_rate_per_sqmt: Government circle rate per square meter — number only. Only if the deed states it.
- sale_consideration: Total sale price in rupees (bainama / pratiphal amount) — number only
- market_value: Market value assessed for stamp duty (maliyat / bazaar mulya) in rupees — number only
- stamp_duty_amount: Stamp duty paid — number only
- registration_no: Registration details from the sub-registrar's endorsement: serial/kramank number, with book (bahi), volume (jild) and pages if legible, e.g. "1234 (Book I, Vol 1000, pp 10-25)"
- registration_date: Date of registration from the sub-registrar's endorsement (DD/MM/YYYY) — not the stamp date
- sub_registrar_office: Name or location of Sub-Registrar office${CLOSING}`

const MAP_CERT_PROMPT = `${BASE_INSTRUCTION}

This is a property map certificate (Naksha Praman Patra) issued by a municipal authority. Extract these fields:

- authority_name: Name of issuing authority (e.g., MDA, Nagar Palika)
- file_no: File reference number
- permit_no: Permit or approval number
- permit_date: Date of permit (DD/MM/YYYY)
- validity_date: Validity or expiry date (DD/MM/YYYY)
- plot_no_from_map: Plot number as shown on this map document
- use_type: Land use type — Residential, Commercial, Mixed, etc.
- scheme_name: Colony or scheme name
- owner_names_from_map: Property owner names only. No addresses or father names. Multiple owners separated by &
- total_plot_area_from_map: Total plot area in sqmt — number only (convert per the unit rules)
- total_coverage_area: Permissible ground coverage area in sqmt — number only
- total_far_area: FAR permissible area in sqmt — number only
- total_bua: Total built-up area in sqmt — number only
- architect_name: Architect or designer name only. No registration number here.
- architect_reg_no: Architect registration number${CLOSING}`

const MAP_DRAWING_PROMPT = `${BASE_INSTRUCTION}

This is an approved or compounded building map drawing (architectural sanction plan) issued by a development authority. The figures are in the AREA STATEMENT table, the floor-wise area table, the title block, and the sanction/compounding stamp. Read those tables cell by cell. Extract these fields:

- authority_name: Full name of the sanctioning authority, e.g. "Moradabad Development Authority"
- approved_map_no: Original approved/sanctioned map number exactly as written, including any prefix and the financial-year part, e.g. "BF/XX/VC/123/2004-05". Do not split or re-punctuate it.
- approved_map_date: Date of the original approval (DD/MM/YYYY)
- compounded_map_no: Compounding (shaman) map number, if this is a compounded map, e.g. "45/2010". Null if not compounded.
- compounded_map_date: Date of the compounding approval (DD/MM/YYYY). Null if not compounded.
- total_plot_area_from_map: Total plot area from the area statement in sqmt — number only. This is the plot area BEFORE any road-widening deduction.
- road_widening_area: Area left/surrendered for road widening in sqmt — number only. Null if the statement has no such row; "0" only if it says nil.
- net_plot_area_from_map: Net plot area after road widening, if the statement gives it, in sqmt — number only
- khasra_breakdown: Khasra numbers with their areas as listed, e.g. "101/2: 1200.00; 102/1: 800.50". Null if not listed.
- floor_plinth_areas: Covered/plinth area per floor from the floor-wise table, in sqmt, e.g. "G.F.: 410.25; F.F.: 395.00; Mumty: 18.40"
- total_covered_area: Total covered/built-up area in sqmt — number only
- far_achieved: FAR achieved/proposed as stated — number only
- ground_coverage_pct: Ground coverage achieved as a percentage — number only
- architect_name: Architect or designer name only. No registration number here.
- architect_reg_no: Architect registration number

CROSS-CHECK before answering: total_plot_area_from_map - road_widening_area must equal net_plot_area_from_map (within 0.05). Small-print digits are easy to misread (e.g. 5051.00 vs 5951.08). If the three figures do not add up, re-read each of them in the area statement. If they still disagree, keep what the document shows, lower the confidence of the doubtful figure, and state the mismatch and your arithmetic in its confidence_reason.${CLOSING}`

const AGREEMENT_PROMPT = `${BASE_INSTRUCTION}

This is an Agreement to Sale document (Bikray Anubandh). Extract these fields:

- agreement_date: Date of agreement (DD/MM/YYYY)
- agreement_stamp_no: Stamp paper or notarization number
- proposed_buyer_names: Full names of proposed buyers only. Do not include father names or addresses. Multiple buyers separated by &
- proposed_buyer_fathers: Father names of proposed buyers only
- proposed_buyer_address: Residential address of proposed buyers only. No names.
- proposed_buyer_mobile: Mobile or contact number
- notary_name: Notary full name only. No registration number here.
- notary_reg_no: Notary registration number${CLOSING}`

/** JSON schema for structured outputs: guarantees a parseable {fields: [...]} response. */
export const EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    fields: {
      type: "array",
      items: {
        type: "object",
        properties: {
          field_name: { type: "string" },
          field_label: { type: "string" },
          // Reason comes before value on purpose: the model generates keys in this order,
          // so it works out the value (sums, conversions) before committing to it.
          confidence_reason: { type: "string" },
          field_value: { type: ["string", "null"] },
          confidence: { type: "string", enum: ["high", "medium", "low", "unreadable"] },
          confidence_score: { type: "number" },
          source_page: { type: ["integer", "null"] },
        },
        required: [
          "field_name",
          "field_label",
          "confidence_reason",
          "field_value",
          "confidence",
          "confidence_score",
          "source_page",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["fields"],
  additionalProperties: false,
} as const

export function getExtractionPrompt(documentType: string): string | null {
  switch (documentType) {
    case "sale_deed":
      return SALE_DEED_PROMPT
    case "map_certificate_written":
    case "map_certificate_digital":
      return MAP_CERT_PROMPT
    case "approved_map_drawing":
      return MAP_DRAWING_PROMPT
    case "agreement_to_sale":
      return AGREEMENT_PROMPT
    default:
      return null
  }
}
