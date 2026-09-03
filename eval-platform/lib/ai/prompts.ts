const BASE_INSTRUCTION = `Extract the requested fields from this document.
Return ONLY a raw JSON array — no markdown fences, no prose, just the array.
Each element must have exactly these keys:
{
  "field_name": "snake_case_identifier",
  "field_label": "Human readable label",
  "field_value": "extracted string value, or null if not found/not present",
  "confidence": "high|medium|low|unreadable",
  "confidence_score": 0.0 to 1.0,
  "confidence_reason": "brief explanation",
  "source_page": page number as integer or null
}
If a field is present but illegible, set confidence to "unreadable" and field_value to null.

TRANSLITERATION RULES (apply to every field):
- Always transliterate Hindi/Devanagari text into English Roman script.
- For names: extract ONLY the person's name — do not include their address, father's name, or any other qualifier.
- For addresses: extract ONLY the address portion — do not include any person's name.
- Names and addresses are separate fields — never mix them.`

const CLOSING = `
IMPORTANT: Transliterate all Hindi/Devanagari text to English Roman script in your response. Return numbers and dates in standard English format.`

const SALE_DEED_PROMPT = `${BASE_INSTRUCTION}

This is a Hindi property sale deed (Vikray Patra). Extract these fields:

- e_stamp_cert_no: E-Stamp Certificate Number (usually at top of document)
- e_stamp_date: Date on E-Stamp (DD/MM/YYYY)
- seller_names: Full names of sellers only. Do not include father names or addresses. Multiple sellers separated by &
- seller_fathers: Father names of sellers only. Format: S/O [father name]
- seller_address: Residential address of sellers only. No names.
- buyer_names: Full names of buyers/purchasers only. Do not include father names or addresses. Multiple buyers separated by &
- buyer_fathers: Father names of buyers only
- buyer_address: Residential address of buyers only. No names.
- plot_number: Plot or Khasra number
- area_sqmt: Area in square meters — number only, no units
- colony_name: Colony, scheme, or society name
- tehsil: Tehsil name
- district: District name
- boundary_north: Northern boundary description
- boundary_south: Southern boundary description
- boundary_east: Eastern boundary description
- boundary_west: Western boundary description
- circle_rate_per_sqmt: Government circle rate per square meter — number only
- sale_consideration: Total sale price in rupees — number only
- stamp_duty_amount: Stamp duty paid — number only
- registration_date: Date of registration (DD/MM/YYYY)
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
- total_plot_area_from_map: Total plot area in sqmt — number only
- total_coverage_area: Permissible ground coverage area in sqmt — number only
- total_far_area: FAR permissible area in sqmt — number only
- total_bua: Total built-up area in sqmt — number only
- architect_name: Architect or designer name only. No registration number here.
- architect_reg_no: Architect registration number${CLOSING}`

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

export function getExtractionPrompt(documentType: string): string | null {
  switch (documentType) {
    case "sale_deed":
      return SALE_DEED_PROMPT
    case "map_certificate_written":
    case "map_certificate_digital":
      return MAP_CERT_PROMPT
    case "agreement_to_sale":
      return AGREEMENT_PROMPT
    default:
      return null
  }
}
