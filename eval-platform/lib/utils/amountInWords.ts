/**
 * Indian numbering system (crore / lakh / thousand) amount-in-words.
 * Pure — no I/O. Decimal in, string out.
 *
 *   421400000        -> "Rupees forty two crore fourteen lakh only"
 *   1234.50          -> "Rupees one thousand two hundred thirty four and fifty paise only"
 */
import { Decimal } from "@/lib/units"

const ONES = [
  "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
]
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]

/** 0..99 */
function twoDigits(n: number): string {
  if (n < 20) return ONES[n]
  const t = TENS[Math.floor(n / 10)]
  const o = ONES[n % 10]
  return o ? `${t} ${o}` : t
}

/** 0..999 */
function threeDigits(n: number): string {
  const h = Math.floor(n / 100)
  const rest = n % 100
  const parts: string[] = []
  if (h) parts.push(`${ONES[h]} hundred`)
  if (rest) parts.push(twoDigits(rest))
  return parts.join(" ")
}

/**
 * Indian grouping: the rightmost 3 digits, then 2 at a time.
 * Beyond crore, groups keep pairing: arab (100 crore), kharab (10000 crore).
 * Reports in practice cap at crore, so higher groups fold into "crore"
 * (e.g. 12,34,00,00,000 reads as "one thousand two hundred thirty four crore").
 */
function integerToWords(n: bigint): string {
  if (n === 0n) return "zero"

  const crore = n / 10000000n
  const lakh = (n / 100000n) % 100n
  const thousand = (n / 1000n) % 100n
  const hundreds = n % 1000n

  const parts: string[] = []
  // Recurse for >= 1000 crore so arbitrarily large amounts still read correctly.
  if (crore > 0n) parts.push(`${integerToWords(crore)} crore`)
  if (lakh > 0n) parts.push(`${twoDigits(Number(lakh))} lakh`)
  if (thousand > 0n) parts.push(`${twoDigits(Number(thousand))} thousand`)
  if (hundreds > 0n) parts.push(threeDigits(Number(hundreds)))

  return parts.join(" ")
}

export interface AmountInWordsOptions {
  /** Leading word. Default "Rupees". Pass "" to omit. */
  prefix?: string
  /** Trailing word. Default "only". Pass "" to omit. */
  suffix?: string
}

/**
 * Paise are rounded to 2dp (half-up) before being spoken — a report cannot
 * print a fraction of a paisa.
 */
export function amountInWords(
  amount: Decimal | string | number,
  options: AmountInWordsOptions = {},
): string {
  const { prefix = "Rupees", suffix = "only" } = options

  const d = new Decimal(amount.toString()).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
  const negative = d.isNegative()
  const abs = d.abs()

  const rupees = BigInt(abs.floor().toFixed(0))
  const paise = Number(abs.minus(abs.floor()).times(100).toFixed(0))

  const chunks: string[] = []
  if (prefix) chunks.push(prefix)
  if (negative) chunks.push("minus")

  if (rupees === 0n && paise > 0) {
    chunks.push(`${twoDigits(paise)} paise`)
  } else {
    chunks.push(integerToWords(rupees))
    if (paise > 0) chunks.push(`and ${twoDigits(paise)} paise`)
  }

  if (suffix) chunks.push(suffix)
  return chunks.join(" ")
}
