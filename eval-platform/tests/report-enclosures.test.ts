import test from "node:test"
import assert from "node:assert/strict"
import fs from "fs"
import PizZip from "pizzip"
import sharp from "sharp"
import { appendEnclosures, enclosuresList, prepareImage, categoryLabel, type EnclosureSection } from "@/lib/reports/enclosures"

const jpeg = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#c0272d" } }).jpeg().toBuffer()

test("prepareImage: images normalised to JPEG <= 1600px; PDFs rejected", async () => {
  const img = await prepareImage(await jpeg(4000, 3000), "Front View")
  assert.ok(img)
  assert.equal(img!.width, 1600)
  assert.equal(img!.height, 1200)
  assert.equal(await prepareImage(Buffer.from("%PDF-1.4 not an image")), null)
  assert.equal(categoryLabel("gps_photo"), "GPS Photo")
})

test("appendEnclosures: titled pages in order, photos 9 per page with captions", async () => {
  const one = (await prepareImage(await jpeg(800, 600)))!
  const photos = await Promise.all(
    Array.from({ length: 10 }, async (_, i) => (await prepareImage(await jpeg(600, 800), categoryLabel(i ? "admin_office" : "front_view")))!),
  )
  const sections: EnclosureSection[] = [
    { title: "LOCATION PLAN", listText: "Location / key plan of the property", images: [one] },
    { title: "GOOGLE MAP", listText: "Google map", images: [] }, // nothing uploaded -> no page, not listed
    { title: "PHOTOGRAPHS OF THE PROPERTY", listText: "Photographs of the property", grid: true, images: photos },
  ]
  const zip = new PizZip(fs.readFileSync("public/templates/firm_report_template.docx"))
  appendEnclosures(zip, sections)

  const doc = zip.file("word/document.xml")!.asText()
  const tail = doc.slice(doc.indexOf("LOCATION PLAN"))
  assert.ok(tail.indexOf("LOCATION PLAN") < tail.indexOf("PHOTOGRAPHS OF THE PROPERTY"))
  assert.ok(!doc.includes("GOOGLE MAP"))
  assert.ok(doc.includes("PHOTOGRAPHS OF THE PROPERTY (contd.)"), "10 photos -> second grid page")
  assert.equal((tail.match(/<w:drawing>/g) ?? []).length, 11)
  assert.ok(tail.includes(">Front View<") && tail.includes(">Admin Office<"))
  assert.ok(doc.lastIndexOf("<w:sectPr") > doc.lastIndexOf("<w:drawing>"), "pages inserted before the final sectPr")
  assert.equal(zip.file(/^word\/media\/enc\d+\.jpeg$/).length, 11)
  assert.match(zip.file("word/_rels/document.xml.rels")!.asText(), /rIdEnc11/)
  assert.match(zip.file("[Content_Types].xml")!.asText(), /Extension="jpeg"/)

  assert.equal(
    enclosuresList(sections),
    "1. Declaration from the valuer\n2. Model code of conduct for valuer\n3. Location / key plan of the property\n4. Photographs of the property",
  )
})
