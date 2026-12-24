/**
 * Golden regression fixture — "A.C. Brothers", transcribed from the signed
 * report. This is the acceptance gate for the valuation engine.
 *
 * Values here are what the REPORT SAYS, not what the engine computes. Where the
 * two disagree, the test prints the delta and fails. Do not edit a number here
 * to make a test pass — the report is the source of truth and a mismatch is a
 * question for the domain expert.
 */
import type { CalcInput } from "@/lib/valuation/engine"

/** Land parcels as listed in the deed, in acres. */
export const PARCELS = [
  { khasraNo: "1321", areaValue: "0.26", areaUnit: "acre" as const },
  { khasraNo: "1322", areaValue: "0.39", areaUnit: "acre" as const },
  { khasraNo: "1323", areaValue: "0.16", areaUnit: "acre" as const },
  { khasraNo: "1327", areaValue: "0.09", areaUnit: "acre" as const },
  { khasraNo: "1320", areaValue: "0.184", areaUnit: "acre" as const },
  { khasraNo: "1324", areaValue: "0.30", areaUnit: "acre" as const },
  { khasraNo: "1310", areaValue: "0.37435", areaUnit: "acre" as const },
  { khasraNo: "1309", areaValue: "0.1884", areaUnit: "acre" as const },
]

export const REPORTED = {
  totalAcres: "1.94675",
  /** As printed in the report. */
  totalPlotAreaSqmt: "7878.00",
  roadWideningDeductionSqmt: "93.38",
  netPlotAreaSqmt: "7784.62",

  constructionArea: "8250.88",
  circleLandValue: "256892460",
  circleBuildingValue: "140264960",
  guidelineValue: "397158000",

  marketLandValue: "299707870",
  floorNet: {
    Basement: "39258405",
    "G.F.": "48150630",
    "F.F.": "26100000",
    Mumty: "2202187.50",
  } as Record<string, string>,
  buildingValueTotal: "115711222.50",

  fairMarketValue: "421400000",
  /** The signed report prints these. The engine computes 358190000 / 316050000. */
  realisableValue: "358200000",
  distressValue: "316000000",

  amountInWords: "Rupees forty two crore fourteen lakh only",
}

export const FIRM_SETTINGS = {
  realisablePct: "85",
  distressPct: "75",
  buildingTotalLifeYears: 75,
  guidelineRounding: "nearest_thousand" as const,
  fmvRounding: "nearest_lakh" as const,
  // Region units deliberately unconfigured — this case is in acres.
  bighaToSqmt: null,
  biswaToSqmt: null,
  biswansiToSqmt: null,
}

export const AC_BROTHERS: CalcInput = {
  netPlotAreaSqmt: REPORTED.netPlotAreaSqmt,

  baseLandCircleRate: "30000",
  circleRateAdjustments: [{ reason: "colony road", pct: "10" }],
  constructionCircleRate: "17000", // RCC B-class
  boundaryWallValue: "0",

  adoptedLandRate: "38500",

  floors: [
    { floorLabel: "Basement", plinthAreaSqmt: "2908.03", ageYears: 22, replacementRate: "15000", depreciationPct: "10" },
    { floorLabel: "G.F.", plinthAreaSqmt: "3147.10", ageYears: 22, replacementRate: "17000", depreciationPct: "10" },
    { floorLabel: "F.F.", plinthAreaSqmt: "2000.00", ageYears: 22, replacementRate: "14500", depreciationPct: "10" },
    { floorLabel: "Mumty", plinthAreaSqmt: "195.75", ageYears: 22, replacementRate: "12500", depreciationPct: "10" },
  ],

  services: [
    { label: "Compound wall", value: "3000000" },
    { label: "Pavements", value: "1000000" },
    { label: "Goods lift", value: "2000000" },
  ],

  firmSettings: FIRM_SETTINGS,
}
