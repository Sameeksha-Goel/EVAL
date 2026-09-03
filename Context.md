# EVAL — Project Context Document
*Update the "Current Status" section every time you 
finish something. Paste this entire document at the 
start of every new chat.*

---

## What Is EVAL

AI-powered valuation workflow platform for property 
valuation firms in India. Automates document extraction,
site visit workflows, report generation, and case 
tracking.

Built for my father's firm as the first real user.
Eventually a SaaS product for all valuation firms 
in India.

---

## The Firm (First Customer)

Name:         Goel Consultants & Engineers
Valuer:       Atul Kumar, B.E. (Civil)
Reg No:       CAT-1-245-2002, F.I.V.-14990
IBBI Reg:     IBBI/RV/02/2019/10527
Address:      MIG B-38, Ram Ganga Vihar-I, 
              Kanth Road, Moradabad - 244001
Phone:        9897421301
Email:        atultashu@gmail.com
City:         Moradabad, Uttar Pradesh

---

## The Problem Being Solved

Current manual workflow:
1. Bank/client sends document bundle 
   (sale deed, maps, agreement — mixed formats, 
   often handwritten Hindi)
2. Staff manually reads and extracts all property 
   data from documents
3. Field staff visits site, takes photos, 
   records observations on paper
4. Drafter manually types everything into 
   Word template
5. Valuer reviews, calculates valuations manually,
   signs and stamps
6. PDF sent to bank
7. Bank requests revisions → repeat

Key pain points:
- Same data typed 8-10 times across one report
- Manual arithmetic for valuation calculations
- No tracking of pending cases or NEC status
- Photo embedding done manually in Word
- ~3-4 hours per case across all staff
- 30-80 cases per month

---

## Case Types

### Type 1: Third Party Purchase
Someone wants a loan to BUY a property they don't 
own yet. Most complex case, most documents.

Required documents:
- Sale deed (registered, often in Hindi)
- Agreement to sale (between current owner 
  and proposed buyer)
- Map certificate (written form — often poor 
  quality handwritten photocopy)
- Map certificate (digital version from UPOBPAS)
- Approved map drawing (architectural blueprint)
- Site visit photos
- NEC (Non-Encumbrance Certificate)

Extra fields needed:
- Proposed purchaser names, addresses, mobile

### Type 2: Present Owner
Current owner wants loan against their own property.
Same as Type 1 minus the agreement to sale.

Required documents:
- Sale deed
- Map certificate (written)
- Map certificate (digital)
- Approved map drawing
- Site visit photos
- NEC

### Type 3: Small House
Simpler residential property, no approved map exists.

Required documents:
- Sale deed
- Site visit photos
- NEC

### Type 4: Old House
Same as small house.

Required documents:
- Sale deed
- Site visit photos
- NEC

### NEC (All case types)
Non-Encumbrance Certificate — confirms the sale deed
submitted has no legal disputes or encumbrances.
Needs to be tracked per case (received / pending).

---

## Real Case Reference

We have one complete real case in the project files:
Property:   Plot No. E-22, TDI City, Kanth Road, 
            Moradabad
Owners:     Arun Veer Singh & Gopal Gupta
Buyer:      Devendra Singh & Beena Rani
Bank:       State Bank of India, RASMECC, Moradabad
FMV:        Rs. 1,20,00,000
Type:       Third party purchase

Documents in this case:
- Sale_deed_Client.pdf (9 pages, Hindi, registered)
- Agreement_third_party.pdf (3 pages)
- Approved_map_certificate_written_form.pdf 
  (1 page, poor quality handwritten scan)
- Map_certificate_govt_1.pdf 
  (4 pages, clean digital version)
- Approved_Map_Client_.pdf 
  (1 page, architectural drawing)
- site_visit_photos.pdf (11 photos)
- Final_valuation_report.pdf (16 pages, the output)

---

## Tech Stack

Frontend:     Next.js 14 (App Router)
Styling:      Tailwind CSS
UI Components:shadcn/ui
Backend:      Next.js API Routes
Database:     PostgreSQL
ORM:          Prisma
File Storage: Cloudflare R2
AI:           Claude API — claude-sonnet (Vision)
              for document extraction
Auth:         NextAuth.js
Hosting:      Vercel (frontend + API)
DB Hosting:   Railway or Render
Email:        Resend
Maps:         Google Maps Platform

---

## Users and Roles

admin        Full access. Manages staff, templates,
             settings, billing.

valuer       Reviews extracted data. Enters valuation
             rates and judgment inputs. Approves and
             finalizes reports. Signs off on cases.

drafter      Creates cases. Uploads documents. Reviews
             and corrects AI-extracted fields. Triggers
             report generation. Manages case pipeline.

field_staff  Mobile only. Sees assigned site visits.
             Fills observation checklist. Uploads 
             photos. Captures GPS. Marks visit done.

---

## Database Schema

### firms
id, name, address, city, phone, email, logo_url,
valuer_name, valuer_designation, valuer_reg_no,
ibbi_reg_no, fiv_reg_no, pan_number, gstin,
created_at

### users
id, firm_id, name, email, password_hash, role,
phone, is_active, created_at

### cases
id, firm_id, case_number, case_type,
bank_name, bank_branch, bank_ref_number,
purpose_of_val,
property_address, plot_number, colony_name,
tehsil, district, state, area_sqmt, area_unit,
property_type, property_subtype,
latitude, longitude,
owner_names[], owner_fathers[], owner_address,
purchaser_names[], purchaser_fathers[],
purchaser_mobile, purchaser_address,
date_received, date_inspection, date_valuation,
date_submitted,
status, assigned_valuer, assigned_drafter,
assigned_field,
nec_received, nec_document_id,
notes, created_at, updated_at

Case status enum:
received | documents_pending |
extraction_in_progress | extraction_review |
site_visit_pending | site_visit_done |
drafting | valuer_review | submitted |
revision_requested | completed | invoiced

Case type enum:
third_party_purchase | present_owner |
small_house | old_house

### documents
id, case_id, firm_id, document_type,
file_name, file_url, file_size_bytes,
mime_type, page_count,
ocr_status, ocr_started_at, ocr_completed_at,
ocr_error,
is_low_quality, is_handwritten, is_duplicate,
duplicate_of,
uploaded_by, uploaded_at

Document type enum:
sale_deed | agreement_to_sale |
map_certificate_written | map_certificate_digital |
approved_map_drawing | site_visit_photos |
nec | bank_letter | other

OCR status enum:
pending | processing | completed | failed

### extracted_fields
id, document_id, case_id,
field_name, field_label, field_value,
field_value_raw, source_page, source_bbox,
confidence, confidence_score, confidence_reason,
is_verified, verified_value, verified_by,
verified_at, was_corrected,
cross_check_status, cross_check_notes,
created_at

Confidence enum: high | medium | low | unreadable
Cross check enum: not_checked | matched | 
                  mismatch | only_in_this_doc

### site_visits
id, case_id, assigned_to,
scheduled_date, visited_at,
gps_lat, gps_lng, gps_accuracy_m,
locality_type, surrounding_use, flooding_risk,
civic_distance_km, land_level, plot_shape,
road_available, road_type, road_width_over20ft,
is_landlocked, water_available,
sewerage_available, power_available,
is_corner_plot, occupancy_status,
boundary_north, boundary_south,
boundary_east, boundary_west,
dim_north_m, dim_south_m,
dim_east_m, dim_west_m,
dimensions_match,
building_type, construction_type, year_built,
floors_count, gf_height_m, ff_height_m,
gf_plinth_sqmt, ff_plinth_sqmt,
condition_exterior, condition_interior,
future_life_yrs,
wiring_type, fittings_class,
wc_count, washbasin_count, water_pump,
status, field_notes,
created_at, completed_at

### site_photos
id, site_visit_id, case_id,
file_url, thumbnail_url, file_size_bytes,
category, caption, photo_order,
gps_lat, gps_lng, taken_at,
uploaded_by, uploaded_at

Photo category enum:
front_view | side_view | rear_view |
road_view | interior | boundary_wall |
compound | neighbours | other

### valuation_inputs
id, case_id,
land_circle_rate, circle_rate_ref,
construction_circle_rate, construction_class,
adopted_land_rate, market_rate_basis,
comparable_ref,
gf_construction_rate, ff_construction_rate,
boundary_wall_value, boundary_wall_desc,
extra_items (JSONB), amenities (JSONB),
miscellaneous (JSONB),
final_fmv_override, valuer_notes,
entered_by, created_at, updated_at

### valuation_results
id, case_id,
circle_land_value, circle_building_value,
circle_boundary_value, guideline_value,
market_land_value, market_gf_value,
market_ff_value, market_services_value,
total_market_value,
fair_market_value, realisable_value,
distress_value,
calculation_inputs (JSONB),
calculated_at

### reports
id, case_id, version, template_used, status,
file_url, file_url_pdf,
generated_at, generated_by,
revision_requested_at, revision_reason,
revision_count,
submitted_at, submitted_to

Report status enum:
draft | review | final | submitted

### invoices
id, case_id, firm_id,
invoice_number, amount, gst_amount,
total_amount, status,
issued_at, paid_at, payment_method,
created_at

Invoice status enum:
draft | sent | paid | cancelled

---

## Key Fields Extracted From Documents

These are the fields the AI extraction engine must
find from uploaded documents:

FROM SALE DEED:
e_stamp_cert_no, e_stamp_date, document_type,
seller_names[], seller_fathers[], seller_addresses[],
buyer_names[], buyer_fathers[], buyer_addresses[],
plot_number, area_sqmt, area_unit,
colony_name, tehsil, district,
boundary_north, boundary_south,
boundary_east, boundary_west,
circle_rate_per_sqmt, circle_rate_page_ref,
circle_rate_code, market_value_as_per_circle,
sale_consideration, stamp_duty_amount,
registration_date, sub_registrar_office,
payment_details[]

FROM AGREEMENT TO SALE (third party only):
agreement_date, agreement_stamp_no,
proposed_buyer_names[], proposed_buyer_fathers[],
proposed_buyer_addresses[], proposed_buyer_mobile,
notary_name, notary_reg_no

FROM MAP CERTIFICATE:
authority_name, file_no, permit_no,
permit_date, validity_date,
plot_no_from_map, use_type, scheme_name,
owner_names_from_map[],
total_plot_area_from_map,
total_coverage_area, total_far_area,
total_bua, architect_name, architect_reg_no

---

## Valuation Calculations (Auto-computed)

Circle Rate Method:
  land_circle     = area_sqmt × land_circle_rate
  building_circle = construction_area × 
                    construction_circle_rate
  guideline_value = land_circle + building_circle + 
                    boundary_wall_value

Market Rate Method (per floor):
  replacement = plinth_area × construction_rate
  depreciation = replacement × (age/life) × factor
  net_value = replacement - depreciation

Final Summary:
  total = land + building + extras + 
          amenities + misc + services
  fair_market_value = round(total)
  realisable_value = fmv × 0.90
  distress_value = fmv × 0.75

---

## Valuation Report Structure

The output report has these sections (16 pages):
  
  Page 1:  Section I General (items 1-12)
           Purpose, dates, documents, owner details,
           purchaser details, property description,
           location, classification
  
  Page 2:  Section I continued (items 13-17)
           Boundaries deed vs site, dimensions
           deed vs site, GPS, extent, occupancy
           Section II Characteristics of site
           (17 checklist items)
  
  Page 3:  Section III Circle Rate Valuation
           Section IV Part-A Land Valuation
  
  Page 4:  Section IV Part-B Building Valuation
           Technical details, floor specs
           Section V Floor-wise Specifications
           (construction quality table)
  
  Page 5:  Section VII Electrical Installation
           Section VIII Plumbing Installation
           Section IX Valuation Details Table
           (floor-wise replacement + depreciation)
  
  Page 6:  Section X Extra Items
           Section XI Amenities
           Section XII Miscellaneous
           Section XIII Services
           Total Abstract of Entire Property
           Summary of Valuation (4 final values)
  
  Page 7:  Opinion paragraph + valuer signature
           Branch manager signature block
  
  Page 8:  Declaration-cum-Undertaking
           (valuer compliance declaration)
  
  Page 9:  Model Code of Conduct (Format F)
  
  Pages 10-16: Attachments
           (site photos, map copies, certificates)

Auto-populated sections (no manual input needed):
  - Pages 8, 9 (fixed boilerplate)
  - All calculations (Sections III, IV, IX, summary)
  - Dates (from case record)
  - Owner/purchaser details (from extraction)
  - Boundaries (from extraction + site visit)
  - Firm letterhead (from firm settings)

Manual input required:
  - Adopted market rate (valuer judgment)
  - Construction rates (valuer judgment)
  - Property description text (valuer)
  - Condition assessment (site visit)
  - Comparable reference (valuer research)

---

## API Endpoints

AUTH
  POST /api/auth/login
  POST /api/auth/logout
  GET  /api/auth/me

CASES
  GET    /api/cases
  POST   /api/cases
  GET    /api/cases/:id
  PATCH  /api/cases/:id
  PATCH  /api/cases/:id/status

DOCUMENTS
  POST   /api/cases/:id/documents
  GET    /api/cases/:id/documents
  DELETE /api/documents/:id
  POST   /api/documents/:id/extract

EXTRACTED FIELDS
  GET    /api/cases/:id/fields
  PATCH  /api/fields/:id

SITE VISITS
  POST   /api/cases/:id/site-visit
  PATCH  /api/site-visits/:id
  POST   /api/site-visits/:id/photos
  GET    /api/site-visits/:id

VALUATION
  POST   /api/cases/:id/valuation
  GET    /api/cases/:id/valuation

REPORTS
  POST   /api/cases/:id/report
  GET    /api/cases/:id/report
  POST   /api/cases/:id/report/submit

INVOICES
  POST   /api/cases/:id/invoice
  PATCH  /api/invoices/:id

---

## Environment Variables

DATABASE_URL=postgresql://postgres:<password>@<host>:<port>/railway
NEXTAUTH_SECRET=your_nextauth_secret
NEXTAUTH_URL=http://localhost:3000
ANTHROPIC_API_KEY=your_anthropic_key
AWS_ACCESS_KEY_ID=your_access_key_id
AWS_SECRET_ACCESS_KEY=your_secret_access_key
AWS_REGION=ap-south-1
AWS_S3_BUCKET_NAME=eval-platform-documents
GOOGLE_MAPS_API_KEY=your_google_maps_key
RESEND_API_KEY=your_resend_key
---

## Folder Structure

eval-platform/
├── app/
│   ├── (auth)/login/
│   ├── (dashboard)/
│   │   ├── cases/
│   │   ├── settings/
│   │   └── analytics/
│   └── api/
│       ├── cases/
│       ├── documents/
│       ├── fields/
│       ├── site-visits/
│       ├── valuation/
│       ├── reports/
│       └── invoices/
├── components/
│   ├── ui/
│   ├── cases/
│   ├── documents/
│   ├── extraction/
│   ├── site-visit/
│   └── reports/
├── lib/
│   ├── db/
│   ├── ai/
│   ├── reports/
│   ├── storage/
│   └── utils/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── public/
└── types/

---

## Build Order (Phases)

Phase 1 — Foundation (Chat 2)         ✓
  ✓ Next.js project setup
  ✓ Prisma schema + first migration
  ✓ PostgreSQL running (Railway)
  ✓ All environment variables set

Phase 2 — Auth + Shell (Chat 3)       ✓
  ✓ NextAuth login/logout
  ✓ Role-based session
  ✓ Dashboard layout shell
  ✓ Role-based routing
  ✓ Basic navigation

Phase 3 — Cases (Chat 4)              ✓
  ✓ Cases list page with status badges
  ✓ New case form (3-card layout)
  ✓ Case detail page
  ✓ Auto case numbering (GCE-2026-001)
  ✓ API routes GET + POST /api/cases

Phase 4 — Documents (Chat 5)          ✓
  ✓ File upload UI with document type selector
  ✓ AWS S3 presigned URL upload flow
  ✓ Document list with OCR status badges
  ✓ Delete from DB + S3
  ✓ S3 CORS configured for localhost + production

Phase 5 — AI Extraction (Chat 6)      ✓
  ✓ Claude Vision reads Hindi sale deeds
  ✓ 22 fields extracted per sale deed
  ✓ Map certificate + agreement prompts ready
  ✓ Confidence scoring (high/medium/low/unreadable)
  ✓ Field review UI with verify checkboxes
  ✓ Async extraction with polling
  ✓ Transliteration to English Roman script
  ✓ Boundaries marked unreadable when genuinely unclear

Phase 6 — Extraction Review UI (Chat 7)    ✓
  ✓ Two-panel review page (PDF left, fields right)
  ✓ Document selector dropdown
  ✓ Presigned S3 URLs for secure document viewing
  ✓ Source page links (p.1, p.3 etc) on each field
  ✓ Confidence badges (high/medium/low/unreadable)
  ✓ Editable fields with blur-to-save
  ✓ Verified checkboxes
  ✓ Summary bar (extracted / verified / need review)
  ✓ Review button on cases list

Phase 7 — Site Visit (Chat 8)              ✓
  ✓ Site visit creation and assignment
  ✓ 7-section field form (Visit Info, Site
    Characteristics, Boundaries, Building Details,
    Services, Field Notes, Photos)
  ✓ Auto-save with 1-second debounce
  ✓ GPS capture via browser geolocation
  ✓ Photo upload to S3 with categories
  ✓ Photo grid with delete
  ✓ Mark Complete workflow
  ✓ Site Visits list page
  ✓ Site visit card on case detail page

Phase 8 — Report Generation (Chat 9)       ✓ (partial)
  ✓ Valuation inputs form (land, construction,
    extra items, amenities, miscellaneous)
  ✓ Circle rate + market rate calculations
  ✓ FMV, Realisable (90%), Distress (75%) values
  ✓ HTML report generation with all sections
  ✓ Report preview in iframe
  ✓ Version history
  ✓ Letterhead image integration attempted
  ⚠ Report template needs rebuild using real
    .docx from father's office — scheduled as
    separate task before production deployment

Phase 9 — Invoices + Analytics (Chat 10)
  □ Invoice generation
  □ Payment tracking
  □ Dashboard analytics
  □ Case pipeline overview

Phase 10 — Production (Chat 11)
  □ Staging environment
  □ Production deployment
  □ Monitoring setup
  □ Your father onboarded

---

## Current Status

[ Update this section every time you finish 
  something ]

Planning complete:           ✓
Database schema designed:    ✓
Context document created:    ✓
GitHub repo initialized:     ✓
Railway DB provisioned:      ✓
AWS S3 bucket created:       ✓  
  Bucket: eval-platform-documents
  Region: ap-south-1 (Mumbai)
API keys obtained:           ✓
Claude Code installed:       ✓

Phase 1 complete:            ✓  (Next.js + Prisma + Railway DB)
Phase 2 complete:            ✓  (Auth + Dashboard shell)
Phase 3 complete:            ✓  (Cases module)
Phase 4 complete:            ✓  (Document uploads — AWS S3 presigned URL flow)
Phase 5 complete:            ✓  (AI Extraction — Claude Vision, Hindi transliteration, field review UI)
Phase 6 complete:            ✓  (Extraction Review UI — two-panel viewer, presigned S3 URLs, source page links)
Phase 7 complete:            ✓  (Site Visit — 7-section form, auto-save, GPS, S3 photo upload, mark complete)
Phase 8 complete:            ✓  (partial — valuation calculations working, HTML report generation working,
                                  report preview + version history working, letterhead integration attempted;
                                  NOTE: report template needs rebuild using real .docx from father's office —
                                  scheduled as separate task before production deployment)

Next step: Phase 9 — Dashboard analytics and invoice generation