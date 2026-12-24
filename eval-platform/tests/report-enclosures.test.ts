import test from "node:test"
import assert from "node:assert/strict"
import fs from "fs"
import PizZip from "pizzip"
import sharp from "sharp"
import { appendEnclosures, enclosuresList, prepareImages, categoryLabel, type EnclosureSection } from "@/lib/reports/enclosures"

const jpeg = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#c0272d" } }).jpeg().toBuffer()

/** Minimal valid PDF: `pages` blank A4 pages, with correct xref offsets. */
function pdfBytes(pages: number): Buffer {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(" ")}] /Count ${pages} >>`,
    ...Array.from({ length: pages }, () => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>"),
  ]
  let out = "%PDF-1.4\n"
  const offsets = objs.map((o, i) => {
    const at = out.length
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
    return at
  })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, "latin1")
}

test("prepareImages: image -> JPEG <= 1600px; PDF -> one image per page; junk -> none", async () => {
  const [img] = await prepareImages(await jpeg(4000, 3000), "Front View")
  assert.equal(img.width, 1600)
  assert.equal(img.height, 1200)
  const pages = await prepareImages(pdfBytes(2), "Circle rate")
  assert.equal(pages.length, 2)
  assert.ok(pages[0].height > pages[0].width, "A4 portrait page")
  assert.equal(pages[1].caption, "Circle rate")
  assert.deepEqual(await prepareImages(Buffer.from("%PDF-1.4 broken")), [])
  assert.deepEqual(await prepareImages(Buffer.from("not an image")), [])
  assert.equal(categoryLabel("gps_photo"), "GPS Photo")
})

test("appendEnclosures: titled pages in order, photos 9 per page with captions", async () => {
  const [one] = await prepareImages(await jpeg(800, 600))
  const photos = await Promise.all(
    Array.from({ length: 10 }, async (_, i) => (await prepareImages(await jpeg(600, 800), categoryLabel(i ? "admin_office" : "front_view")))[0]),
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
