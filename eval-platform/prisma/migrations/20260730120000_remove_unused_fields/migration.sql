-- AlterTable
ALTER TABLE "Document" DROP COLUMN "duplicate_of",
DROP COLUMN "is_duplicate";

-- AlterTable
ALTER TABLE "ExtractedField" DROP COLUMN "cross_check_notes",
DROP COLUMN "cross_check_status",
DROP COLUMN "source_bbox";

-- AlterTable
ALTER TABLE "Report" DROP COLUMN "file_url_pdf";

-- AlterTable
ALTER TABLE "ValuationInput" DROP COLUMN "final_fmv_override";

-- DropEnum
DROP TYPE "CrossCheckStatus";
