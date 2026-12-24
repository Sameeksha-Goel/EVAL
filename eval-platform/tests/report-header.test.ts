import test from "node:test"
import assert from "node:assert/strict"
import fs from "fs"
import zlib from "zlib"
import PizZip from "pizzip"
import Docxtemplater from "docxtemplater"
import { setHeaderLogo } from "@/lib/reports/generate-docx"

const template = () => new PizZip(fs.readFileSync("public/templates/firm_report_template.docx"))

/** Minimal valid PNG of the given size (header bytes are all setHeaderLogo reads). */
function png(w: number, h: number): Buffer {
  const chunk = (t: string, d: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length)
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([Buffer.from(t), d])))
    return Buffer.concat([len, Buffer.from(t), d, crc])
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "binary"), chunk("IHDR", ihdr), chunk("IEND", Buffer.alloc(0))])
}

test("letterhead: header is on every page and filled from firm details", () => {
  const zip = template()
  assert.match(zip.file("word/document.xml")!.asText(), /<w:headerReference w:type="default"/)
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true, nullGetter: () => "" })
  doc.render({
    firm_name: "Sample Valuers", firm_address: "1 Example Road, Testpur", valuer_name: "A. Valuer",
    valuer_designation: "B.E. (Civil)", valuer_reg_no: "CAT-0-000", fiv_reg_no: "F.I.V.-0", ibbi_reg_no: "IBBI/RV/0",
    firm_phone: "9000000000", firm_email: "office@example.com",
  })
  const hdr = doc.getZip().file("word/header1.xml")!.asText().replace(/<[^>]+>/g, "")
  for (const s of ["Sample Valuers", "1 Example Road, Testpur", "A. Valuer", "B.E. (Civil)", "CAT-0-000", "F.I.V.-0", "IBBI/RV/0", "9000000000", "office@example.com"])
    assert.ok(hdr.includes(s), `header missing "${s}"`)
  assert.ok(!hdr.includes("{"), "unfilled tag left in header")
})

test("letterhead logo: swapped in and box keeps the logo's aspect ratio", () => {
  const zip = template()
  const logo = png(400, 200)
  setHeaderLogo(zip, logo)
  assert.deepEqual(Buffer.from(zip.file("word/media/logo.png")!.asUint8Array()), logo)
  const hdr = zip.file("word/header1.xml")!.asText()
  assert.match(hdr, /<wp:extent cx="2160000" cy="1080000"\/>/)
  assert.throws(() => setHeaderLogo(template(), Buffer.from("\xff\xd8\xff not a png", "binary")), /PNG/)
})
