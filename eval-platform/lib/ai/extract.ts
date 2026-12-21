import Anthropic from "@anthropic-ai/sdk"
import { prisma } from "@/lib/db/prisma"
import { downloadFileBuffer } from "@/lib/storage/s3"
import { getExtractionPrompt, EXTRACTION_SCHEMA } from "./prompts"
import type { Confidence } from "@prisma/client"

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

interface RawField {
  field_name: string
  field_label: string
  field_value: string | null
  confidence: string
  confidence_score: number
  confidence_reason: string
  source_page: number | null
}

export async function extractDocumentFields(documentId: string): Promise<void> {
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } })
    if (!doc) throw new Error(`Document not found: ${documentId}`)

    const prompt = getExtractionPrompt(doc.document_type)
    if (!prompt) {
      await prisma.document.update({
        where: { id: documentId },
        data: { ocr_status: "completed", ocr_completed_at: new Date() },
      })
      return
    }

    const buffer = await downloadFileBuffer(doc.file_url)
    const base64Data = buffer.toString("base64")
    const isImage = (doc.mime_type ?? "").startsWith("image/")

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const content: any[] = isImage
      ? [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: doc.mime_type ?? "image/jpeg",
              data: base64Data,
            },
          },
          { type: "text", text: prompt },
        ]
      : [
          {
            type: "document",
            source: {
              type: "base64",
              media_type: "application/pdf",
              data: base64Data,
            },
          },
          { type: "text", text: prompt },
        ]

    const response = await anthropic.messages.create({
      model: "claude-sonnet-5-5",
      // Thinking is on by default and counts toward max_tokens, so leave headroom for the JSON.
      max_tokens: 16000,
      messages: [{ role: "user", content }],
      // Structured outputs: the response is guaranteed to match EXTRACTION_SCHEMA.
      output_config: { format: { type: "json_schema", schema: EXTRACTION_SCHEMA } },
    })

    const stopReason = response.stop_reason as string | null
    if (stopReason === "refusal") throw new Error("Model declined to process this document")
    if (stopReason === "max_tokens") throw new Error("Extraction output was cut off (max_tokens reached)")

    // Content may start with a thinking block, so find the text block rather than using content[0].
    const textBlock = response.content.find((b) => b.type === "text")
    const rawText = textBlock && textBlock.type === "text" ? textBlock.text : ""
    const parsed = JSON.parse(rawText) as { fields: RawField[] }
    const fields: RawField[] = parsed.fields ?? []

    // Replace all existing fields for this document with fresh extraction
    await prisma.extractedField.deleteMany({ where: { document_id: documentId } })

    if (fields.length > 0) {
      await prisma.extractedField.createMany({
        data: fields.map((f) => ({
          document_id: documentId,
          case_id: doc.case_id,
          field_name: f.field_name,
          field_label: f.field_label ?? null,
          field_value: f.field_value ?? null,
          field_value_raw: f.field_value ?? null,
          confidence: (f.confidence as Confidence) ?? null,
          confidence_score: typeof f.confidence_score === "number" ? f.confidence_score : null,
          confidence_reason: f.confidence_reason ?? null,
          source_page: typeof f.source_page === "number" ? f.source_page : null,
        })),
      })
    }

    await prisma.document.update({
      where: { id: documentId },
      data: { ocr_status: "completed", ocr_completed_at: new Date() },
    })
  } catch (err) {
    console.error("[extractDocumentFields] error:", err)
    const msg = err instanceof Error ? err.message : String(err)
    await prisma.document
      .update({
        where: { id: documentId },
        data: { ocr_status: "failed", ocr_completed_at: new Date(), ocr_error: msg },
      })
      .catch(() => {})
  }
}
