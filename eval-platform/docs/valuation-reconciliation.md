# A.C. Brothers golden case — what did not reconcile

Take this to the domain expert. Nothing below was worked around; the formulas
are as specified and the deltas are printed by `npm test` on every run.

Reproduce with:

```
npm test
```

The three questions print in an `OPEN RECONCILIATION QUESTIONS` block.

---

## Reconciled exactly (14 of 17 asserted figures)

| Figure | Value |
|---|---|
| constructionArea | 8250.88 sqmt |
| effective land circle rate | 33 000 /sqmt (30 000 + 10%) |
| circle landValue | 256 892 460 |
| circle buildingValue | 140 264 960 |
| market landValue | 299 707 870 |
| building net — Basement | 39 258 405 |
| building net — G.F. | 48 150 630 |
| building net — F.F. | 26 100 000 |
| building net — Mumty | 2 202 187.50 |
| buildingValue total | 115 711 222.50 |
| totalMarketValue (raw) | 421 419 092.50 |
| fairMarketValue | 421 400 000 |
| amountInWords(fmv) | "Rupees forty two crore fourteen lakh only" |

---

## Q1 — `guidelineValue` is 1 000 short

```
landValue 256 892 460 + buildingValue 140 264 960 + boundaryWall 0
  = 397 157 420   (raw)

nearest_thousand  ->  397 157 000
report says           397 158 000
delta                      +1 000
```

`nearest_thousand` (half-up) cannot produce the report's figure — 397 157 420
is below the midpoint, so it rounds down. Only two things explain the report:

1. **The firm rounds guideline value UP to the thousand**, not to nearest. If so
   `RoundingRule` needs an `up_to_thousand` variant and the firm's
   `guidelineRounding` should be set to it.
2. **A boundary wall value of ₹580–1 580 exists** in the real report and is
   missing from the fixture. The circle-rate section does have a
   `boundary_wall_value` slot.

**Question for the expert:** in the circle-rate/guideline section, does the firm
round up to the next thousand, or is there a boundary wall figure I do not have?

Nothing else depends on this — `guidelineValue` does not feed FMV.

---

## Q2 — `realisableValue` and `distressValue` are not `fmv × pct`

```
fmv = 421 400 000

realisable  fmv x 85%  = 358 190 000   report: 358 200 000   delta  +10 000
distress    fmv x 75%  = 316 050 000   report: 316 000 000   delta  -50 000
```

No single half-up rounding rule fits both:

| Rule | realisable | distress |
|---|---|---|
| none | 358 190 000 ✗ | 316 050 000 ✗ |
| nearest_lakh (half-up) | 358 200 000 ✓ | 316 100 000 ✗ |
| down_to_lakh | 358 100 000 ✗ | 316 000 000 ✓ |
| nearest_lakh (banker's) | 358 200 000 ✓ | 316 000 000 ✓ |

Banker's rounding fits both, but only because 316 050 000 lands exactly on a
midpoint and banker's happens to break the tie downward. That is almost
certainly coincidence, not the firm's rule — Indian valuation practice does not
use banker's rounding.

**Most likely:** the valuer rounded each line by hand, upward on one and
downward on the other, with no rule.

**Question for the expert:** are realisable and distress rounded at all? If yes,
to what, and in which direction? If they are hand-adjusted per report, they
should be editable overrides with the computed figure shown beside them —
not a rounding rule.

The engine currently returns the unrounded `fmv × pct`, which is the only
defensible default.

---

## Q3 — the khasra acreages do not sum to 7 878.00 sqmt

```
0.26 + 0.39 + 0.16 + 0.09 + 0.184 + 0.30 + 0.37435 + 0.1884
  = 1.94675 acre                                  (matches the report)

1.94675 x 4046.8564224 = 7 878.2177 sqmt
report says              7 878.00   sqmt
delta                         0.2177 sqmt
```

Validation rule R1's tolerance is 0.05 sqmt, so **R1 fires on the firm's own
signed report**. The report's implied acre factor is 4 046.7446, not
4 046.8564224.

Two possibilities:

1. The eight khasra acreages are themselves rounded to 2–5 dp in the deed, and
   the 7 878.00 came from unrounded source figures.
2. The firm uses a rounded acre constant, or converts via bigha/biswa and back.

**No money figure is affected** — everything downstream uses the report's
7 878.00 → net 7 784.62 → land values, all of which match exactly.

**Question for the expert:** where did 7 878.00 come from — is it the sum of the
khasra areas, or an independently stated total? If independent, R1 should be
downgraded to a warning for agricultural multi-parcel cases.

---

## Fourth thing, not a mismatch but worth raising

Every floor is 22 years old against a 75-year total life, so the straight-line
suggestion is **29.33%** depreciation. The valuer applied **10%**.

That is legitimate judgment and the engine treats it correctly — 10% is the
input, 29.33% is returned as `suggestedDepreciationPct` for display only and is
never applied. But the review UI will show a 19-point gap on every floor of this
case. Worth confirming the suggestion is useful at all, or whether the firm
would rather see a different basis (e.g. depreciation against *remaining* life,
or a condition-based table).
