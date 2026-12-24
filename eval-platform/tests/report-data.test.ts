import test from "node:test"
import assert from "node:assert/strict"
import { Prisma } from "@prisma/client"
import { plotAreaLines, mapsText, parcelTable, siteFlag } from "@/lib/reports/generate-docx"
import { FIRM_ACRE_SQMT } from "@/lib/valuation/acre"
import { getExtractionPrompt } from "@/lib/ai/prompts"

test("plot area: deeds, compounded map, road widening and net add up on the page", () => {
  // Server derives net exactly: 5051 - 176.19 (float would give 4874.809999...)
  const net = new Prisma.Decimal(5051).minus(176.19).toNumber()
  assert.equal(net, 4874.81)
  const l = plotAreaLines({ deedArea: 5058.575, mapArea: 5051, roadWidening: 176.19, net, compounded: true })
  assert.match(l.area_deeds_line, /^5,058\.575 Sqmt\. +\(As per deeds\)$/)
  assert.match(l.area_map_line, /^5,051\.00 Sqmt\. +\(As per compounded map\)$/)
  assert.equal(l.road_widening_area, "176.19 Sqmt.")
  assert.equal(l.net_area_working, "5,051.00 – 176.19 = 4,874.81 Sqmt.")
})

test("plot area: no road widening prints Nil; mismatched net refuses to print", () => {
  const l = plotAreaLines({ deedArea: 0, mapArea: 0, roadWidening: 0, net: 4874.81, compounded: false })
  assert.equal(l.road_widening_area, "Nil")
  assert.equal(l.net_area_working, "4,874.81 Sqmt.")
  assert.throws(() => plotAreaLines({ deedArea: 0, mapArea: 5051, roadWidening: 0, net: 4874.81, compounded: false }), /click Calculate/)
})

test("maps: approved + compounded each with date; none -> N.A.", () => {
  assert.equal(
    mapsText({ approvedNo: "AB/12/2004-05", approvedDate: "05.07.2004", compoundedNo: "45/2010", compoundedDate: "27.04.2011" }),
    "1. Approved map no. AB/12/2004-05 dated 05.07.2004\n2. Compounded map no. 45/2010 dated 27.04.2011",
  )
  assert.equal(mapsText({ approvedNo: "", approvedDate: "", compoundedNo: "", compoundedDate: "" }), "N.A.")
})

test("approved map drawing has its own prompt reading the area statement", () => {
  const p = getExtractionPrompt("approved_map_drawing")
  assert.ok(p, "approved_map_drawing must not fall through to 'no prompt'")
  assert.match(p!, /CROSS-CHECK/)
  for (const f of ["road_widening_area", "total_plot_area_from_map", "compounded_map_no", "floor_plinth_areas", "khasra_breakdown", "approved_map_no"])
    assert.ok(p!.includes(`- ${f}:`), f)
})

test("khasra table: rows grouped by deed, acres -> sqmt at the firm factor, totals match the deeds", () => {
  // Same acreages as a signed report (deed/khasra numbers here are made up).
  const row = (deedNo: string, khasra: string, acres: string) => ({
    deedNo, owner: "Shri A. Owner", khasra, acres: Number(acres),
    sqmt: new Prisma.Decimal(acres).times(FIRM_ACRE_SQMT).toNumber(), // what the save route stores
  })
  const t = parcelTable([row("1001", "11/2", "0.13"), row("1001", "12/1", "0.65"), row("1002", "10/3", "0.47")])
  assert.deepEqual(t.rows.map((r) => [r.sn, r.deed_no, r.owner !== "", r.khasra, r.area_acre, r.area_sqmt]), [
    ["(i).", "1001", true, "11/2", "0.13", "526.0918"],
    ["", "", false, "12/1", "0.65", "2,630.459"],
    ["(ii).", "1002", true, "10/3", "0.47", "1,902.0242"],
  ])
  assert.equal(t.totalAcre, "1.25")
  assert.equal(t.totalSqmtText, "5,058.575")
  assert.match(plotAreaLines({ deedArea: t.totalSqmt, mapArea: 0, roadWidening: 0, net: 1, compounded: false }).area_deeds_line, /^5,058\.575 Sqmt\./)
})

test("site flags: note wins, else Yes-wording / No, unanswered prints a dash", () => {
  assert.equal(siteFlag(true, null, "Fire fighting system is installed."), "Fire fighting system is installed.")
  assert.equal(siteFlag(false, "", "x"), "No")
  assert.equal(siteFlag(null, null, "x"), "—")
  assert.equal(siteFlag(true, " Split ACs in office ", "Yes"), "Split ACs in office")
})
