/**
 * Save -> reload round trip for a typed valuation number, minus the DB:
 * form string -> parseFloat -> JSON body -> route Number() -> Decimal(14,2)
 * column -> page toNumber() -> input value. Must come back unchanged.
 * (The wheel-step bug itself is browser-side: see components/layout/number-wheel-guard.tsx.)
 */
import test from "node:test"
import assert from "node:assert/strict"
import { Decimal } from "@prisma/client/runtime/client"

function saveAndReload(typed: string): string {
  const sent = JSON.parse(JSON.stringify({ replacementRate: parseFloat(typed) }))
  const stored = new Decimal(Number(sent.replacementRate)).toDecimalPlaces(2) // Decimal(14,2)
  return String(stored.toNumber())
}

test("typed 13000 -> save -> reload -> still 13000", () => {
  assert.equal(saveAndReload("13000"), "13000")
})

test("other reported values survive the round trip exactly", () => {
  for (const v of ["22500", "1000000", "17000.5", "4874.81"]) assert.equal(saveAndReload(v), v)
})
