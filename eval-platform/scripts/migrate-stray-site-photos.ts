// One-off migration: finds Document rows mistakenly uploaded as
// document_type = "site_visit_photos" (a UI option that was a dead end --
// the report generator never read photos from the Document table) and
// copies them into SitePhoto, where generate-docx.ts actually looks.
//
// Run with: npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/migrate-stray-site-photos.ts

import "dotenv/config"
import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

async function main() {
  const strays = await prisma.document.findMany({
    where: { document_type: "site_visit_photos" },
    orderBy: { uploaded_at: "asc" },
  })

  console.log("Found " + strays.length + " stray document(s) tagged site_visit_photos.\n")

  let migrated = 0
  let skipped = 0

  for (const doc of strays) {
    const siteVisit = await prisma.siteVisit.findFirst({ where: { case_id: doc.case_id } })

    if (!siteVisit) {
      console.log("SKIP  case " + doc.case_id + " -- no Site Visit record exists yet for this case. (" + doc.file_name + ")")
      skipped++
      continue
    }

    const existingCount = await prisma.sitePhoto.count({ where: { site_visit_id: siteVisit.id } })

    await prisma.sitePhoto.create({
      data: {
        site_visit_id: siteVisit.id,
        case_id: doc.case_id,
        file_url: doc.file_url,
        file_size_bytes: doc.file_size_bytes,
        category: "other",
        caption: "Migrated from Documents: " + doc.file_name,
        photo_order: existingCount + 1,
        uploaded_by: doc.uploaded_by,
      },
    })

    await prisma.document.delete({ where: { id: doc.id } })

    console.log("OK    case " + doc.case_id + " -- moved \"" + doc.file_name + "\" into SitePhoto (order " + (existingCount + 1) + ").")
    migrated++
  }

  console.log("\nDone. Migrated: " + migrated + ". Skipped (no site visit yet): " + skipped + ".")
  await prisma.$disconnect()
}

main().catch(async (err) => {
  console.error(err)
  await prisma.$disconnect()
  process.exit(1)
})
