import test from "node:test"
import assert from "node:assert/strict"
import { previewResponse } from "@/lib/reports/preview"

const docx = Buffer.from("PK\x03\x04 fake docx bytes")

test("preview: generated report streams back with 200 and the same bytes", async () => {
  const res = await previewResponse("reports/f/c/report-v1.docx", async () => docx)
  assert.equal(res.status, 200)
  assert.match(res.headers.get("content-type") ?? "", /wordprocessingml/)
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), docx)
})

test("preview: file missing from storage -> 404, not 500", async () => {
  const res = await previewResponse("k", async () => { throw Object.assign(new Error("gone"), { name: "NoSuchKey" }) })
  assert.equal(res.status, 404)
})

test("preview: storage unreachable -> 503, not 500", async () => {
  const res = await previewResponse("k", async () => { throw new AggregateError([], "") })
  assert.equal(res.status, 503)
})
