import test from "node:test"
import assert from "node:assert/strict"
import fs from "fs"
import PizZip from "pizzip"
import sharp from "sharp"
import { appendEnclosures, enclosuresList, prepareImages, categoryLabel, toPortrait, type EnclosureSection } from "@/lib/reports/enclosures"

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
  const tall = await toPortrait(img)
  assert.deepEqual([tall.width, tall.height], [1200, 1600], "landscape photo turned tall")
  assert.deepEqual((await sharp(tall.data).metadata()).width, 1200)

  // Counter-clockwise: the original's left edge ends up at the bottom (top points left).
  const leftRed = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#0000ff" } })
    .composite([{ input: await sharp({ create: { width: 200, height: 200, channels: 3, background: "#ff0000" } }).png().toBuffer(), left: 0, top: 0 }])
    .jpeg().toBuffer()
  const turned = await toPortrait({ data: leftRed, width: 400, height: 200 })
  const { data: px } = await sharp(turned.data).raw().toBuffer({ resolveWithObject: true })
  const at = (x: number, y: number) => px[(y * 200 + x) * 3] // red channel
  assert.ok(at(100, 350) > 200 && at(100, 50) < 60, "red (old left) is now at the bottom")
})

test("appendEnclosures: own blank-header section, untitled 3x3 photo pages with captions", async () => {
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
  const stamp = await sharp({ create: { width: 300, height: 300, channels: 4, background: "#1f3a93" } }).png().toBuffer()
  appendEnclosures(zip, sections, stamp)

  const doc = zip.file("word/document.xml")!.asText()
  const sects = doc.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/g)!
  assert.equal(sects.length, 2, "report section + enclosure section")
  assert.match(sects[0], /rIdHdr1|headerReference/, "report keeps its letterhead")
  assert.match(sects[1], /r:id="rIdEncHdr"/, "enclosures get the blank header")
  assert.match(sects[1], /w:top="284"/, "slim margins")
  const tail = doc.slice(doc.indexOf(sects[0]))
  assert.ok(tail.includes("LOCATION PLAN"))
  assert.ok(!doc.includes("GOOGLE MAP"))
  assert.ok(!doc.includes("PHOTOGRAPHS OF THE PROPERTY"), "photo pages have no title")
  assert.equal((tail.match(/<w:tbl>/g) ?? []).length, 2, "10 photos -> two grid pages")
  assert.equal((tail.match(/<w:drawing>/g) ?? []).length, 11 + 3, "11 images + a seal per page")
  assert.ok(tail.includes(">Front View<") && tail.includes(">Admin Office<"))
  assert.ok(doc.lastIndexOf("<w:sectPr") > doc.lastIndexOf("<w:drawing>"), "pages inserted before the final sectPr")
  const hdr = zip.file("word/header_enc.xml")!.asText()
  assert.equal(hdr.includes("<w:t"), false, "no letterhead text on enclosures")
  assert.equal((tail.match(/<wp:anchor[^>]*behindDoc="0"[\s\S]*?<wp:align>center<\/wp:align>[\s\S]*?r:embed="rIdStamp"/g) ?? []).length, 3, "seal over every enclosure page")
  assert.match(zip.file("word/_rels/document.xml.rels")!.asText(), /Id="rIdStamp"[^>]*media\/firm_stamp\.png/)
  assert.ok(zip.file("word/media/firm_stamp.png"))
  assert.equal(zip.file(/^word\/media\/enc\d+\.jpeg$/).length, 11)
  assert.match(zip.file("word/_rels/document.xml.rels")!.asText(), /rIdEnc11/)
  assert.match(zip.file("[Content_Types].xml")!.asText(), /Extension="jpeg"[\s\S]*header_enc\.xml/)

  assert.equal(
    enclosuresList(sections),
    "1. Declaration from the valuer\n2. Model code of conduct for valuer\n3. Location / key plan of the property\n4. Photographs of the property",
  )
})
