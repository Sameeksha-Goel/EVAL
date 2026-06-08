-- CreateEnum
CREATE TYPE "Role" AS ENUM ('admin', 'valuer', 'drafter', 'field_staff');

-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('received', 'documents_pending', 'extraction_in_progress', 'extraction_review', 'site_visit_pending', 'site_visit_done', 'drafting', 'valuer_review', 'submitted', 'revision_requested', 'completed', 'invoiced');

-- CreateEnum
CREATE TYPE "CaseType" AS ENUM ('third_party_purchase', 'present_owner', 'small_house', 'old_house');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('sale_deed', 'agreement_to_sale', 'map_certificate_written', 'map_certificate_digital', 'approved_map_drawing', 'site_visit_photos', 'nec', 'bank_letter', 'other');

-- CreateEnum
CREATE TYPE "OcrStatus" AS ENUM ('pending', 'processing', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "Confidence" AS ENUM ('high', 'medium', 'low', 'unreadable');

-- CreateEnum
CREATE TYPE "CrossCheckStatus" AS ENUM ('not_checked', 'matched', 'mismatch', 'only_in_this_doc');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('draft', 'review', 'final', 'submitted');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('draft', 'sent', 'paid', 'cancelled');

-- CreateEnum
CREATE TYPE "SiteVisitStatus" AS ENUM ('pending', 'completed');

-- CreateTable
CREATE TABLE "Firm" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "logo_url" TEXT,
    "valuer_name" TEXT,
    "valuer_designation" TEXT,
    "valuer_reg_no" TEXT,
    "ibbi_reg_no" TEXT,
    "fiv_reg_no" TEXT,
    "pan_number" TEXT,
    "gstin" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Firm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "firm_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "phone" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Case" (
    "id" TEXT NOT NULL,
    "firm_id" TEXT NOT NULL,
    "case_number" TEXT NOT NULL,
    "case_type" "CaseType" NOT NULL,
    "bank_name" TEXT,
    "bank_branch" TEXT,
    "bank_ref_number" TEXT,
    "purpose_of_val" TEXT,
    "property_address" TEXT,
    "plot_number" TEXT,
    "colony_name" TEXT,
    "tehsil" TEXT,
    "district" TEXT,
    "state" TEXT,
    "area_sqmt" DOUBLE PRECISION,
    "area_unit" TEXT,
    "property_type" TEXT,
    "property_subtype" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "owner_names" TEXT[],
    "owner_fathers" TEXT[],
    "owner_address" TEXT,
    "purchaser_names" TEXT[],
    "purchaser_fathers" TEXT[],
    "purchaser_mobile" TEXT,
    "purchaser_address" TEXT,
    "date_received" TIMESTAMP(3),
    "date_inspection" TIMESTAMP(3),
    "date_valuation" TIMESTAMP(3),
    "date_submitted" TIMESTAMP(3),
    "status" "CaseStatus" NOT NULL DEFAULT 'received',
    "assigned_valuer" TEXT,
    "assigned_drafter" TEXT,
    "assigned_field" TEXT,
    "nec_received" BOOLEAN NOT NULL DEFAULT false,
    "nec_document_id" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "firm_id" TEXT NOT NULL,
    "document_type" "DocumentType" NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "file_size_bytes" INTEGER,
    "mime_type" TEXT,
    "page_count" INTEGER,
    "ocr_status" "OcrStatus" NOT NULL DEFAULT 'pending',
    "ocr_started_at" TIMESTAMP(3),
    "ocr_completed_at" TIMESTAMP(3),
    "ocr_error" TEXT,
    "is_low_quality" BOOLEAN NOT NULL DEFAULT false,
    "is_handwritten" BOOLEAN NOT NULL DEFAULT false,
    "is_duplicate" BOOLEAN NOT NULL DEFAULT false,
    "duplicate_of" TEXT,
    "uploaded_by" TEXT,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtractedField" (
    "id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "field_name" TEXT NOT NULL,
    "field_label" TEXT,
    "field_value" TEXT,
    "field_value_raw" TEXT,
    "source_page" INTEGER,
    "source_bbox" JSONB,
    "confidence" "Confidence",
    "confidence_score" DOUBLE PRECISION,
    "confidence_reason" TEXT,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_value" TEXT,
    "verified_by" TEXT,
    "verified_at" TIMESTAMP(3),
    "was_corrected" BOOLEAN NOT NULL DEFAULT false,
    "cross_check_status" "CrossCheckStatus" NOT NULL DEFAULT 'not_checked',
    "cross_check_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtractedField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteVisit" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "assigned_to" TEXT,
    "scheduled_date" TIMESTAMP(3),
    "visited_at" TIMESTAMP(3),
    "gps_lat" DOUBLE PRECISION,
    "gps_lng" DOUBLE PRECISION,
    "gps_accuracy_m" DOUBLE PRECISION,
    "locality_type" TEXT,
    "surrounding_use" TEXT,
    "flooding_risk" BOOLEAN,
    "civic_distance_km" DOUBLE PRECISION,
    "land_level" TEXT,
    "plot_shape" TEXT,
    "road_available" BOOLEAN,
    "road_type" TEXT,
    "road_width_over20ft" BOOLEAN,
    "is_landlocked" BOOLEAN,
    "water_available" BOOLEAN,
    "sewerage_available" BOOLEAN,
    "power_available" BOOLEAN,
    "is_corner_plot" BOOLEAN,
    "occupancy_status" TEXT,
    "boundary_north" TEXT,
    "boundary_south" TEXT,
    "boundary_east" TEXT,
    "boundary_west" TEXT,
    "dim_north_m" DOUBLE PRECISION,
    "dim_south_m" DOUBLE PRECISION,
    "dim_east_m" DOUBLE PRECISION,
    "dim_west_m" DOUBLE PRECISION,
    "dimensions_match" BOOLEAN,
    "building_type" TEXT,
    "construction_type" TEXT,
    "year_built" INTEGER,
    "floors_count" INTEGER,
    "gf_height_m" DOUBLE PRECISION,
    "ff_height_m" DOUBLE PRECISION,
    "gf_plinth_sqmt" DOUBLE PRECISION,
    "ff_plinth_sqmt" DOUBLE PRECISION,
    "condition_exterior" TEXT,
    "condition_interior" TEXT,
    "future_life_yrs" INTEGER,
    "wiring_type" TEXT,
    "fittings_class" TEXT,
    "wc_count" INTEGER,
    "washbasin_count" INTEGER,
    "water_pump" BOOLEAN,
    "status" "SiteVisitStatus" NOT NULL DEFAULT 'pending',
    "field_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "SiteVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SitePhoto" (
    "id" TEXT NOT NULL,
    "site_visit_id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "thumbnail_url" TEXT,
    "file_size_bytes" INTEGER,
    "category" TEXT,
    "caption" TEXT,
    "photo_order" INTEGER,
    "gps_lat" DOUBLE PRECISION,
    "gps_lng" DOUBLE PRECISION,
    "taken_at" TIMESTAMP(3),
    "uploaded_by" TEXT,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SitePhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValuationInput" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "land_circle_rate" DOUBLE PRECISION,
    "circle_rate_ref" TEXT,
    "construction_circle_rate" DOUBLE PRECISION,
    "construction_class" TEXT,
    "adopted_land_rate" DOUBLE PRECISION,
    "market_rate_basis" TEXT,
    "comparable_ref" TEXT,
    "gf_construction_rate" DOUBLE PRECISION,
    "ff_construction_rate" DOUBLE PRECISION,
    "boundary_wall_value" DOUBLE PRECISION,
    "boundary_wall_desc" TEXT,
    "extra_items" JSONB,
    "amenities" JSONB,
    "miscellaneous" JSONB,
    "final_fmv_override" DOUBLE PRECISION,
    "valuer_notes" TEXT,
    "entered_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ValuationInput_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValuationResult" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "circle_land_value" DOUBLE PRECISION,
    "circle_building_value" DOUBLE PRECISION,
    "circle_boundary_value" DOUBLE PRECISION,
    "guideline_value" DOUBLE PRECISION,
    "market_land_value" DOUBLE PRECISION,
    "market_gf_value" DOUBLE PRECISION,
    "market_ff_value" DOUBLE PRECISION,
    "market_services_value" DOUBLE PRECISION,
    "total_market_value" DOUBLE PRECISION,
    "fair_market_value" DOUBLE PRECISION,
    "realisable_value" DOUBLE PRECISION,
    "distress_value" DOUBLE PRECISION,
    "calculation_inputs" JSONB,
    "calculated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ValuationResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "template_used" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'draft',
    "file_url" TEXT,
    "file_url_pdf" TEXT,
    "generated_at" TIMESTAMP(3),
    "generated_by" TEXT,
    "revision_requested_at" TIMESTAMP(3),
    "revision_reason" TEXT,
    "revision_count" INTEGER NOT NULL DEFAULT 0,
    "submitted_at" TIMESTAMP(3),
    "submitted_to" TEXT,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "firm_id" TEXT NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "amount" DOUBLE PRECISION,
    "gst_amount" DOUBLE PRECISION,
    "total_amount" DOUBLE PRECISION,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'draft',
    "issued_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "payment_method" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Case_case_number_key" ON "Case"("case_number");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoice_number_key" ON "Invoice"("invoice_number");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "Firm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "Firm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_assigned_valuer_fkey" FOREIGN KEY ("assigned_valuer") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_assigned_drafter_fkey" FOREIGN KEY ("assigned_drafter") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_assigned_field_fkey" FOREIGN KEY ("assigned_field") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "Firm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractedField" ADD CONSTRAINT "ExtractedField_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractedField" ADD CONSTRAINT "ExtractedField_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractedField" ADD CONSTRAINT "ExtractedField_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteVisit" ADD CONSTRAINT "SiteVisit_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteVisit" ADD CONSTRAINT "SiteVisit_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SitePhoto" ADD CONSTRAINT "SitePhoto_site_visit_id_fkey" FOREIGN KEY ("site_visit_id") REFERENCES "SiteVisit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SitePhoto" ADD CONSTRAINT "SitePhoto_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SitePhoto" ADD CONSTRAINT "SitePhoto_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValuationInput" ADD CONSTRAINT "ValuationInput_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValuationResult" ADD CONSTRAINT "ValuationResult_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_generated_by_fkey" FOREIGN KEY ("generated_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "Firm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
