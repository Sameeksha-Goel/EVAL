// Backfill for the valuation-engine-v2 schema.
//
//   SiteVisit.gf_plinth_sqmt / ff_plinth_sqmt  ->  BuildingFloor rows
//   Case.area_sqmt                             ->  a single LandParcel row
//
// Must run and be verified in production BEFORE the follow-up migration drops
// the legacy columns.
//
// IDEMPOTENT: a case that already has BuildingFloor / LandParcel rows is left
// alone. Re-running is safe and reports "skip".
//
// Run with:
//   npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/migrate-floors.ts --dry-run
//   npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/migrate-floors.ts

import "dotenv/config"
import { PrismaClient, Prisma } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { toSqmt, type AreaUnit } from "../lib/units"

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

const DRY_RUN = process.argv.includes("--dry-run")

const D = Prisma.Decimal

/** Legacy Case.area_unit is a free-text column. Map what we can, refuse the rest. */
function parseAreaUnit(raw: string | null): AreaUnit | null {
  if (!raw) return "sqmt" // historical default: area_sqmt was always stored in sqmt
  const u = raw.trim().toLowerCase().replace(/[\s._-]/g, "")
  const map: Record<string, AreaUnit> = {
    sqmt: "sqmt", sqm: "sqmt", sqmtr: "sqmt", squaremeter: "sqmt", squaremetre: "sqmt", m2: "sqmt",
    sqft: "sqft", sqfeet: "sqft", squarefeet: "sqft", ft2: "sqft",
    sqyd: "sqyd", sqyard: "sqyd", squareyard: "sqyd", gaj: "sqyd",
    acre: "acre", acres: "acre",
    hectare: "hectare", hectares: "hectare", ha: "hectare",
    bigha: "bigha", biswa: "biswa", biswansi: "biswansi",
  }
  return map[u] ?? null
}

interface Stats {
  floorsCreated: number
  parcelsCreated: number
  casesSkipped: number
  warnings: string[]
}

async function backfillFloors(stats: Stats) {
  console.log("\n--- BuildingFloor backfill ---")

  const visits = await prisma.siteVisit.findMany({
    where: { OR: [{ gf_plinth_sqmt: { not: null } }, { ff_plinth_sqmt: { not: null } }] },
    orderBy: { created_at: "asc" },
  })
  console.log(`${visits.length} site visit(s) carry legacy gf_/ff_ plinth data.`)

  // The valuer judgment percentage. Read per firm rather than hardcoding 10.
  const settingsByFirm = new Map<string, Prisma.Decimal>()

  for (const v of visits) {
    const existing = await prisma.buildingFloor.count({ where: { caseId: v.case_id } })
    if (existing > 0) {
      console.log(`SKIP  case ${v.case_id} -- already has ${existing} BuildingFloor row(s).`)
      stats.casesSkipped++
      continue
    }

    const c = await prisma.case.findUnique({ where: { id: v.case_id } })
    if (!c) {
      stats.warnings.push(`site visit ${v.id} references missing case ${v.case_id}`)
      continue
    }

    if (!settingsByFirm.has(c.firm_id)) {
      const fs = await prisma.firmSettings.findUnique({ where: { firmId: c.firm_id } })
      if (!fs) {
        stats.warnings.push(
          `firm ${c.firm_id} has no FirmSettings row -- run the v2 migration's seed first. Skipping case ${c.id}.`,
        )
        continue
      }
      settingsByFirm.set(c.firm_id, fs.defaultDepreciationPct)
    }
    const depreciationPct = settingsByFirm.get(c.firm_id)!

    // Age is derived from year_built where present; the legacy schema had no
    // per-floor age. Left null rather than guessed when year_built is absent.
    const ageYears =
      v.year_built != null && v.visited_at != null
        ? v.visited_at.getFullYear() - v.year_built
        : null

    const rows: Prisma.BuildingFloorUncheckedCreateInput[] = []
    const legacy: Array<[string, number | null, number | null, number]> = [
      ["G.F.", v.gf_plinth_sqmt, v.gf_height_m, 0],
      ["F.F.", v.ff_plinth_sqmt, v.ff_height_m, 1],
    ]

    for (const [label, plinth, height, sortOrder] of legacy) {
      if (plinth == null) continue
      rows.push({
        caseId: c.id,
        sortOrder,
        floorLabel: label,
        plinthAreaSqmt: new D(plinth),
        heightM: height == null ? null : new D(height),
        ageYears,
        // No per-floor rate existed. ValuationInput.gf_/ff_construction_rate is
        // the closest thing; resolved below, else 0 with a warning.
        replacementRate: new D(0),
        depreciationPct,
        constructionType: v.construction_type,
        conditionExterior: v.condition_exterior,
        conditionInterior: v.condition_interior,
      })
    }

    // Pull the legacy per-floor rates off the most recent ValuationInput.
    const vi = await prisma.valuationInput.findFirst({
      where: { case_id: c.id },
      orderBy: { created_at: "desc" },
    })
    for (const r of rows) {
      const rate = r.floorLabel === "G.F." ? vi?.gf_construction_rate : vi?.ff_construction_rate
      if (rate != null) r.replacementRate = new D(rate)
      else
        stats.warnings.push(
          `case ${c.id} floor ${r.floorLabel}: no legacy construction rate found; replacementRate set to 0 and MUST be entered by the valuer before this case is re-run.`,
        )
    }

    if (rows.length === 0) continue

    console.log(
      `${DRY_RUN ? "DRY  " : "WRITE"} case ${c.case_number}: ` +
        rows.map((r) => `${r.floorLabel} ${r.plinthAreaSqmt} sqmt @ ${r.replacementRate}`).join(", "),
    )

    if (!DRY_RUN) await prisma.buildingFloor.createMany({ data: rows })
    stats.floorsCreated += rows.length
  }
}

async function backfillParcels(stats: Stats) {
  console.log("\n--- LandParcel backfill ---")

  const cases = await prisma.case.findMany({
    where: { area_sqmt: { not: null } },
    orderBy: { created_at: "asc" },
  })
  console.log(`${cases.length} case(s) carry a legacy area_sqmt scalar.`)

  for (const c of cases) {
    const existing = await prisma.landParcel.count({ where: { caseId: c.id } })
    if (existing > 0) {
      console.log(`SKIP  case ${c.case_number} -- already has ${existing} LandParcel row(s).`)
      stats.casesSkipped++
      continue
    }

    const areaSqmt = new D(c.area_sqmt!)
    if (areaSqmt.lte(0)) {
      stats.warnings.push(`case ${c.case_number}: area_sqmt is ${areaSqmt}; skipped.`)
      continue
    }

    // area_sqmt was always stored in sqmt regardless of what area_unit said,
    // so the parcel is recorded as sqmt/sqmt. area_unit is only used to warn.
    const declared = parseAreaUnit(c.area_unit)
    if (declared === null) {
      stats.warnings.push(
        `case ${c.case_number}: area_unit "${c.area_unit}" not recognised. Parcel recorded in sqmt; confirm with the valuer.`,
      )
    }

    console.log(
      `${DRY_RUN ? "DRY  " : "WRITE"} case ${c.case_number}: 1 parcel, ${areaSqmt} sqmt` +
        (c.plot_number ? ` (plot ${c.plot_number})` : ""),
    )

    if (!DRY_RUN) {
      await prisma.$transaction([
        prisma.landParcel.create({
          data: {
            caseId: c.id,
            sortOrder: 0,
            plotNo: c.plot_number,
            ownerNames: c.owner_names,
            areaValue: areaSqmt,
            areaUnit: "sqmt",
            areaSqmt,
            tehsil: c.tehsil,
            district: c.district,
          },
        }),
        // Keep the new scalars consistent with the parcel we just wrote so R1/R2
        // pass immediately rather than firing on every backfilled case.
        prisma.case.update({
          where: { id: c.id },
          data: {
            totalPlotAreaSqmt: areaSqmt,
            roadWideningDeductionSqmt: c.roadWideningDeductionSqmt ?? new D(0),
            netPlotAreaSqmt: areaSqmt.minus(c.roadWideningDeductionSqmt ?? new D(0)),
          },
        }),
      ])
    }
    stats.parcelsCreated++
  }
}

async function main() {
  console.log(
    DRY_RUN
      ? "DRY RUN -- no writes will be made.\n"
      : "LIVE RUN -- writing to " + (process.env.DATABASE_URL ?? "").replace(/:[^:@]*@/, ":***@") + "\n",
  )

  // Sanity check: units.ts is imported so a bad build fails here, not mid-write.
  if (!toSqmt(1, "sqmt").equals(1)) throw new Error("units.ts sanity check failed")

  const stats: Stats = { floorsCreated: 0, parcelsCreated: 0, casesSkipped: 0, warnings: [] }

  await backfillFloors(stats)
  await backfillParcels(stats)

  console.log("\n" + "=".repeat(60))
  console.log(`BuildingFloor rows ${DRY_RUN ? "to create" : "created"}: ${stats.floorsCreated}`)
  console.log(`LandParcel rows   ${DRY_RUN ? "to create" : "created"}: ${stats.parcelsCreated}`)
  console.log(`Cases skipped (already migrated):  ${stats.casesSkipped}`)

  if (stats.warnings.length) {
    console.log(`\n${stats.warnings.length} WARNING(S) -- needs a human:`)
    for (const w of stats.warnings) console.log("  - " + w)
  }
  console.log("=".repeat(60))
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
