/**
 * Enclosure pages appended after the report text: location plan -> google map
 * -> circle-rate pages -> site photographs. Images are embedded directly into
 * the .docx zip (no image module). The letterhead header repeats on these
 * pages, so each enclosure page carries the firm's stamp.
 */
import type PizZip from "pizzip"
import sharp from "sharp"

export interface PreparedImage {
  data: Buffer
  width: number
  height: number
  caption?: string
}

export interface EnclosureSection {
  /** Page title, e.g. "LOCATION PLAN". */
  title: string
  /** Line in the opinion page's "Enclosures" list. */
  listText: string
  images: PreparedImage[]
  /** 3 x 3 captioned grid (photos) instead of one full-page image each. */
  grid?: boolean
}

/** ponytail: page cap so a whole circle-rate book upload can't balloon the report; raise if real uploads need more. */
const MAX_PDF_PAGES = 20

const isPdf = (b: Buffer) => b.subarray(0, 5).toString("latin1") === "%PDF-"
/** ISO-BMFF "ftyp" with a HEIC/HEIF brand (iPhone photos). sharp's prebuilt libvips has no HEVC decoder. */
const isHeic = (b: Buffer) =>
  b.subarray(4, 8).toString("latin1") === "ftyp" &&
  /heic|heix|hevc|hevx|mif1|msf1|heim|heis/.test(b.subarray(8, 64).toString("latin1"))

/** EXIF-rotate, cap at 1600 px, JPEG q80. */
async function normalise(img: sharp.Sharp, caption?: string): Promise<PreparedImage> {
  const { data, info } = await img
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" }) // transparent PNG/PDF areas print white, not black
    .jpeg({ quality: 80 })
    .toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height, caption }
}

/**
 * Turn one upload into enclosure images:
 *   PDF  -> one image per page (pdf.js render, max MAX_PDF_PAGES)
 *   HEIC -> decoded to pixels, then JPEG
 *   other images -> normalised JPEG
 * Returns [] for anything unreadable (skipped, never fails the report).
 */
export async function prepareImages(buf: Buffer, caption?: string): Promise<PreparedImage[]> {
  try {
    if (isPdf(buf)) {
      const { pdf } = await import("pdf-to-img")
      const out: PreparedImage[] = []
      for await (const png of await pdf(buf, { scale: 2 })) {
        out.push(await normalise(sharp(png), caption))
        if (out.length >= MAX_PDF_PAGES) break
      }
      return out
    }
    if (isHeic(buf)) {
      const { default: decode } = await import("heic-decode")
      const { width, height, data } = await decode({ buffer: buf })
      return [await normalise(sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } }), caption)]
    }
    return [await normalise(sharp(buf), caption)]
  } catch (err) {
    console.error("[enclosures] could not read upload as an image", err)
    return []
  }
}

/** "admin_office" -> "Admin Office" */
export const categoryLabel = (c: string | null | undefined) =>
  (c ?? "Photograph").replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()).replace(/\bGps\b/, "GPS")

// ------------------------------------------------------------------ Phase 2 stubs

/**
 * TODO(phase 2): Google Static Maps image for the case GPS (P14), stamped.
 * GET https://maps.googleapis.com/maps/api/staticmap?center={lat},{lng}&zoom=17
 *   &size=640x640&scale=2&maptype=hybrid&markers=color:red|{lat},{lng}&key=GOOGLE_MAPS_API_KEY
 * Return the PNG bytes; the caller already places it in the google-map slot.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function googleStaticMap(_lat: number | null | undefined, _lng: number | null | undefined): Promise<Buffer | null> {
  return null
}

/**
 * TODO(phase 2): circle-rate book pages for the locality (P15/P16), with the
 * matching row highlighted. Needs a stored library of book pages keyed by
 * locality. Until then the valuer uploads the pages as "Circle Rate Document".
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function circleRateBookPages(_locality: string | null | undefined): Promise<Buffer[]> {
  return []
}

// ------------------------------------------------------------------ docx assembly

const EMU_PER_CM = 360000
const FULL = { w: 17 * EMU_PER_CM, h: 20 * EMU_PER_CM } // usable body below the 6 cm letterhead band
const CELL = { w: 5.4 * EMU_PER_CM, h: 5.6 * EMU_PER_CM }
const PER_PAGE = 9
const COLS = 3

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

function fit(img: PreparedImage, box: { w: number; h: number }) {
  const scale = Math.min(box.w / img.width, box.h / img.height)
  return { cx: Math.round(img.width * scale), cy: Math.round(img.height * scale) }
}

function drawing(rId: string, id: number, cx: number, cy: number) {
  return (
    `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>` +
    `<wp:docPr id="${id}" name="Enclosure ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
    `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="enc${id}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>` +
    `</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  )
}

const para = (runs: string, jc = "center", after = 0) =>
  `<w:p><w:pPr><w:spacing w:before="0" w:after="${after}"/><w:jc w:val="${jc}"/></w:pPr>${runs}</w:p>`
const text = (t: string, sz: number, bold = false) =>
  `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${bold ? "<w:b/><w:u w:val=\"single\"/>" : ""}<w:sz w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`
const PAGE_BREAK = `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`

/**
 * Append enclosure pages before the document's final section properties.
 * Mutates the zip (document.xml, its rels, media, content types).
 */
export function appendEnclosures(zip: PizZip, sections: EnclosureSection[]): void {
  const withImages = sections.filter((s) => s.images.length)
  if (!withImages.length) return

  let n = 0
  const rels: string[] = []
  const add = (img: PreparedImage) => {
    n += 1
    const rId = `rIdEnc${n}`
    zip.file(`word/media/enc${n}.jpeg`, img.data)
    rels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/enc${n}.jpeg"/>`)
    return { rId, id: 2000 + n }
  }

  let body = ""
  for (const s of withImages) {
    if (s.grid) {
      for (let p = 0; p < s.images.length; p += PER_PAGE) {
        const page = s.images.slice(p, p + PER_PAGE)
        const rows: string[] = []
        for (let r = 0; r < page.length; r += COLS) {
          const cells = page.slice(r, r + COLS).map((img) => {
            const { rId, id } = add(img)
            const { cx, cy } = fit(img, CELL)
            return `<w:tc><w:tcPr><w:tcW w:w="3243" w:type="dxa"/></w:tcPr>${para(drawing(rId, id, cx, cy))}${para(text(img.caption ?? "", 18), "center", 120)}</w:tc>`
          })
          while (cells.length < COLS) cells.push(`<w:tc><w:tcPr><w:tcW w:w="3243" w:type="dxa"/></w:tcPr><w:p/></w:tc>`)
          rows.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.join("")}</w:tr>`)
        }
        body +=
          PAGE_BREAK +
          para(text(p === 0 ? s.title : `${s.title} (contd.)`, 24, true), "center", 160) +
          `<w:tbl><w:tblPr><w:tblW w:w="9729" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/></w:tblPr>` +
          `<w:tblGrid>${`<w:gridCol w:w="3243"/>`.repeat(COLS)}</w:tblGrid>${rows.join("")}</w:tbl>`
      }
    } else {
      s.images.forEach((img, i) => {
        const { rId, id } = add(img)
        const { cx, cy } = fit(img, FULL)
        body += PAGE_BREAK + para(text(s.images.length > 1 ? `${s.title} (${i + 1}/${s.images.length})` : s.title, 24, true), "center", 160)
        body += para(drawing(rId, id, cx, cy))
      })
    }
  }

  const docPath = "word/document.xml"
  const doc = zip.file(docPath)!.asText()
  const at = doc.lastIndexOf("<w:sectPr")
  zip.file(docPath, doc.slice(0, at) + body + doc.slice(at))

  const relsPath = "word/_rels/document.xml.rels"
  zip.file(relsPath, zip.file(relsPath)!.asText().replace("</Relationships>", rels.join("") + "</Relationships>"))

  const ctPath = "[Content_Types].xml"
  const ct = zip.file(ctPath)!.asText()
  if (!/Extension="jpe?g"/i.test(ct))
    zip.file(ctPath, ct.replace("<Default Extension=\"xml\"", "<Default Extension=\"jpeg\" ContentType=\"image/jpeg\"/><Default Extension=\"xml\""))
}

/** Opinion-page "Enclosures" list: items 1-2 are always in the report text; then what's attached. */
export function enclosuresList(sections: EnclosureSection[]): string {
  const items = ["Declaration from the valuer", "Model code of conduct for valuer", ...sections.filter((s) => s.images.length).map((s) => s.listText)]
  return items.map((t, i) => `${i + 1}. ${t}`).join("\n")
}
