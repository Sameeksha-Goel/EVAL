import { NextResponse } from "next/server"
import { downloadFileBuffer } from "@/lib/storage/s3"

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

/** Stream a stored report .docx, mapping storage failures to a status that says what went wrong. */
export async function previewResponse(key: string, download: (key: string) => Promise<Buffer> = downloadFileBuffer) {
  try {
    const buffer = await download(key)
    return new NextResponse(new Uint8Array(buffer), { headers: { "Content-Type": DOCX, "Cache-Control": "no-store" } })
  } catch (err) {
    console.error("[report/preview]", key, err)
    if ((err as { name?: string }).name === "NoSuchKey")
      return NextResponse.json({ error: "Report file is missing from storage. Generate the report again." }, { status: 404 })
    return NextResponse.json({ error: "File storage is unreachable. Check that MinIO is running." }, { status: 503 })
  }
}
