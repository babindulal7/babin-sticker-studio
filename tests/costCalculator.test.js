import { describe, it, expect } from "vitest";
import {
  COST_LIMITS,
  CURRENCY,
  costEstimateCsv,
  costPerVerifiedLabel,
  estimateCost,
  formatNpr,
  lowStockWarnings,
  stockDeductionPlan,
  verifiedLabelCount,
} from "../src/utils/costCalculator.js";
import { deriveHistory } from "../src/utils/jobHistory.js";

// Every expected number below is worked out by hand, so a change in the arithmetic fails a test.
// Sheet: 8 labels a sheet, a pack of 100 sheets for NPR 2,000 (NPR 20 a sheet).
const A4 = {
  id: "a4-8up",
  name: "A4 label sheet, 8 up",
  kind: "sheet",
  labelsPerUnit: 8,
  packPriceNpr: 2000,
  unitsPerPack: 100,
};
// Roll: 300 labels a roll, NPR 1,500 a roll.
const ROLL = {
  id: "dk-11209",
  name: "Roll of 300 labels",
  kind: "roll",
  labelsPerUnit: 300,
  packPriceNpr: 1500,
  unitsPerPack: 1,
};
const INK = { basis: "estimated", mlPerUnit: 2, pricePerMlNpr: 5 };
const LAMINATION = { pricePerUnitNpr: 15 };
const ADJUSTMENTS = [
  { label: "Courier", amountNpr: 150, reason: "Stock delivered to the shop" },
  { label: "Repeat client discount", amountNpr: -50, reason: "Repeat client" },
];

describe("formatNpr and currency", () => {
  it("uses NPR", () => {
    expect(CURRENCY).toBe("NPR");
  });

  it("formats whole paisa with thousands separators", () => {
    expect(formatNpr(1234.5)).toBe("NPR 1,234.50");
    expect(formatNpr(0)).toBe("NPR 0.00");
    expect(formatNpr(1234567.8)).toBe("NPR 1,234,567.80");
    expect(formatNpr(-7)).toBe("-NPR 7.00");
  });
});

describe("estimateCost from labels to deliver", () => {
  const plan = estimateCost({
    media: A4,
    labelsRequested: 100,
    failureAllowance: 0.05,
    ink: INK,
    lamination: LAMINATION,
    adjustments: ADJUSTMENTS,
  });

  it("is valid and allows for failed labels in the printed count", () => {
    expect(plan.ok).toBe(true);
    expect(plan.labels.printed).toBe(106); // 100 / 0.95, rounded up to whole labels
    expect(plan.units.exact).toBe(13.25);
    expect(plan.units.whole).toBe(14);
  });

  it("gives the expected good labels per sheet", () => {
    expect(plan.expectedGoodPerUnit).toBe(7.6);
  });

  it("charges material by the labels printed", () => {
    const material = plan.lines.find((l) => l.kind === "material");
    expect(material.amountNpr).toBe(265); // 2000 x 106 / (8 x 100)
    expect(material.unitCostNpr).toBe(20);
  });

  it("adds ink, lamination and adjustments to the total", () => {
    const amountOf = (kind) => plan.lines.find((l) => l.kind === kind).amountNpr;
    expect(amountOf("ink")).toBe(132.5);
    expect(amountOf("lamination")).toBe(198.75);
    expect(plan.lines.filter((l) => l.kind === "adjustment").map((l) => l.amountNpr)).toEqual([150, -50]);
    expect(plan.totalNpr).toBe(696.25);
  });

  it("makes the lines add up exactly to the total", () => {
    const sumInPaisa = plan.lines.reduce((sum, l) => sum + Math.round(l.amountNpr * 100), 0);
    expect(sumInPaisa / 100).toBe(plan.totalNpr);
  });

  it("gives the expected cost per label to deliver", () => {
    expect(plan.costPerVerifiedLabel).toEqual({ npr: 6.96, basis: "planned", denominator: 100 });
  });

  it("splits the cost per printed label", () => {
    expect(plan.perPrintedLabel.materialNpr).toBe(2.5);
    expect(plan.perPrintedLabel.inkNpr).toBe(1.25);
    expect(plan.perPrintedLabel.totalNpr).toBe(6.57);
  });

  it("records each assumption with whether it was entered or estimated", () => {
    const basisOf = (key) => plan.assumptions.find((a) => a.key === key).basis;
    expect(basisOf("failureAllowance")).toBe("entered");
    expect(basisOf("packPriceNpr")).toBe("entered");
    expect(basisOf("ink")).toBe("estimated");
    expect(plan.estimated).toBe(true);
  });

  it("is plain data that survives a JSON round trip", () => {
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
  });
});

describe("estimateCost defaults, rolls and rounding", () => {
  it("uses a 5 % allowance, marked estimated, when none is entered", () => {
    const plan = estimateCost({ media: A4, labelsRequested: 100 });
    expect(plan.labels.printed).toBe(106);
    expect(plan.assumptions.find((a) => a.key === "failureAllowance")).toEqual({
      key: "failureAllowance",
      label: "Failed-label allowance",
      value: 0.05,
      basis: "estimated",
    });
    expect(plan.warnings[0]).toContain("5 %");
  });

  it("charges a roll by the labels printed and counts it whole for stock", () => {
    const plan = estimateCost({ media: ROLL, labelsRequested: 50, failureAllowance: 0.1 });
    expect(plan.labels.printed).toBe(56); // 50 / 0.9, rounded up
    expect(plan.lines[0].amountNpr).toBe(280); // 1500 x 56 / 300
    expect(plan.units.whole).toBe(1);
    expect(plan.stockUse).toEqual({ itemId: "dk-11209", kind: "roll", units: 1 });
  });

  it("rounds to whole paisa", () => {
    const plan = estimateCost({
      media: { ...A4, packPriceNpr: 1000, unitsPerPack: 3, labelsPerUnit: 4 },
      printedLabels: 10,
    });
    expect(plan.lines[0].amountNpr).toBe(833.33);
    expect(plan.lines[0].unitCostNpr).toBe(333.33);
    expect(plan.totalNpr).toBe(833.33);
  });

  it("keeps an actual printed count, spoiled labels included", () => {
    const plan = estimateCost({ media: A4, printedLabels: 106, verifiedLabels: 90 });
    expect(plan.basis).toBe("actual");
    expect(plan.labels).toEqual({ requested: null, printed: 106, verified: 90 });
    expect(plan.totalNpr).toBe(265);
  });

  it("works out the cost per verified label from the verified count", () => {
    const plan = estimateCost({ media: A4, printedLabels: 106, verifiedLabels: 90 });
    expect(plan.costPerVerifiedLabel).toEqual({ npr: 2.94, basis: "verified", denominator: 90 });
  });

  it("does not divide by zero before any label has been verified", () => {
    const plan = estimateCost({ media: A4, printedLabels: 106, verifiedLabels: 0 });
    expect(plan.costPerVerifiedLabel).toBeNull();
    expect(plan.warnings.join(" ")).toContain("verification");
  });
});

describe("estimateCost refuses bad input", () => {
  it("needs the label stock", () => {
    const r = estimateCost({ labelsRequested: 10 });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain("Choose the label stock");
  });

  it("needs ink to say whether it is entered or estimated", () => {
    const r = estimateCost({
      media: A4,
      labelsRequested: 10,
      ink: { mlPerUnit: 2, pricePerMlNpr: 5 },
    });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toContain("entered or estimated");
  });

  it("keeps the failed-label allowance from 0 % to 50 %", () => {
    expect(estimateCost({ media: A4, labelsRequested: 10, failureAllowance: 0.6 }).ok).toBe(false);
    expect(estimateCost({ media: A4, labelsRequested: 10, failureAllowance: -0.1 }).ok).toBe(false);
    expect(estimateCost({ media: A4, labelsRequested: 10, failureAllowance: 0.5 }).ok).toBe(true);
  });

  it("takes labels to deliver or labels printed, not both and not neither", () => {
    expect(estimateCost({ media: A4 }).ok).toBe(false);
    expect(estimateCost({ media: A4, labelsRequested: 10, printedLabels: 10 }).ok).toBe(false);
  });

  it("caps a job at the labels one job can hold", () => {
    const r = estimateCost({ media: A4, labelsRequested: COST_LIMITS.labels + 1 });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain(String(COST_LIMITS.labels));
  });

  it("needs a reason for every manual adjustment", () => {
    const r = estimateCost({
      media: A4,
      labelsRequested: 10,
      adjustments: [{ label: "Courier", amountNpr: 150 }],
    });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain("reason");
  });

  it("does not count more verified labels than were printed", () => {
    const r = estimateCost({ media: A4, printedLabels: 10, verifiedLabels: 11 });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toContain("More labels");
  });

  it("takes a verified count only for labels already printed", () => {
    const r = estimateCost({ media: A4, labelsRequested: 10, verifiedLabels: 5 });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toContain("already printed");
  });

  it("returns no totals for a refused estimate, and does not throw without input", () => {
    const r = estimateCost({ media: A4 });
    expect(r.totalNpr).toBeNull();
    expect(r.lines).toHaveLength(0);
    expect(estimateCost().ok).toBe(false);
  });
});

describe("costPerVerifiedLabel", () => {
  it("divides the total by the verified labels, to the paisa", () => {
    expect(costPerVerifiedLabel(696.25, 90)).toBe(7.74);
  });

  it("is null when no label has passed verification", () => {
    expect(costPerVerifiedLabel(696.25, 0)).toBeNull();
  });
});

describe("verifiedLabelCount", () => {
  it("counts labels that are verified or applied, each once", () => {
    const view = {
      labels: new Map([
        ["A#1", { status: "verified" }],
        ["A#2", { status: "applied" }],
        ["A#3", { status: "printed" }],
        ["A#4", { status: "spoiled" }],
      ]),
    };
    expect(verifiedLabelCount(view)).toBe(2);
  });

  it("reads an empty real history as zero", () => {
    expect(verifiedLabelCount(deriveHistory([]))).toBe(0);
  });

  it("is zero without a view", () => {
    expect(verifiedLabelCount(null)).toBe(0);
  });
});

describe("costEstimateCsv", () => {
  const csvPlan = estimateCost({
    media: A4,
    labelsRequested: 100,
    failureAllowance: 0.05,
    ink: INK,
    lamination: LAMINATION,
    adjustments: [...ADJUSTMENTS, { label: "=SUM(A1)", amountNpr: 0, reason: "Delivery, Kathmandu" }],
  });
  const csv = costEstimateCsv(csvPlan);

  it("starts with a header row and ends each row with CRLF", () => {
    expect(csv.split("\r\n")[0]).toBe("section,item,basis,quantity,unit,unit_cost_npr,amount_npr,reason");
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("carries the total", () => {
    expect(csv).toContain("total,Total,,,,,696.25,");
  });

  it("shows ink as estimated and never as measured", () => {
    expect(csv).toContain("ink,Ink,estimated,13.25,sheet,10,132.5,");
    expect(csv.includes("measured")).toBe(false);
  });

  it("names the expected cost per label and its basis", () => {
    expect(csv).toContain("per_label,Expected cost per label to deliver,planned,100,label,6.96");
  });

  it("quotes a reason that contains a comma", () => {
    expect(csv).toContain('"Delivery, Kathmandu"');
  });

  it("stops a text cell from running as a formula", () => {
    expect(csv).toContain("'=SUM(A1)");
  });

  it("is empty for a refused estimate", () => {
    expect(costEstimateCsv(estimateCost({ media: A4 }))).toBe("");
  });
});

describe("stockDeductionPlan", () => {
  const inventory = [
    {
      id: "a4-8up",
      name: "A4 label sheet, 8 up",
      kind: "sheet",
      onHandUnits: 40,
      reorderLevelUnits: 20,
    },
    { id: "dk-11209", name: "Roll of 300 labels", kind: "roll", onHandUnits: 3 },
  ];
  const use = { itemId: "a4-8up", kind: "sheet", units: 14 };

  it("takes the sheets a completed job used", () => {
    const plan = stockDeductionPlan({ inventory, stockUse: use, outcome: "completed" });
    expect(plan.ok).toBe(true);
    expect(plan.deductUnits).toBe(14);
    expect(plan.onHandAfter).toBe(26);
    expect(plan.shortBy).toBe(0);
    expect(plan.warnings).toHaveLength(0);
  });

  it("returns the new stock list without changing the one it was given", () => {
    const plan = stockDeductionPlan({ inventory, stockUse: use, outcome: "completed" });
    expect(plan.inventoryAfter[0].onHandUnits).toBe(26);
    expect(inventory[0].onHandUnits).toBe(40);
  });

  it("takes nothing for a cancelled print unless the operator confirms waste", () => {
    const plan = stockDeductionPlan({ inventory, stockUse: use, outcome: "cancelled" });
    expect(plan.nothingDeducted).toBe(true);
    expect(plan.onHandAfter).toBe(40);
  });

  it("takes only the confirmed waste of a failed print", () => {
    const plan = stockDeductionPlan({
      inventory,
      stockUse: use,
      outcome: "failed",
      confirmedWasteUnits: 2,
    });
    expect(plan.deductUnits).toBe(2);
    expect(plan.onHandAfter).toBe(38);
  });

  it("reports a shortfall and keeps stock at zero", () => {
    const short = [{ ...inventory[0], onHandUnits: 10 }];
    const plan = stockDeductionPlan({ inventory: short, stockUse: use, outcome: "completed" });
    expect(plan.shortBy).toBe(4);
    expect(plan.onHandAfter).toBe(0);
    expect(plan.warnings[0]).toContain("short");
  });

  it("warns when stock falls to its reorder level, and buys nothing", () => {
    const low = [{ ...inventory[0], onHandUnits: 30 }];
    const plan = stockDeductionPlan({ inventory: low, stockUse: use, outcome: "completed" });
    expect(plan.onHandAfter).toBe(16);
    expect(plan.warnings).toHaveLength(1);
    expect(plan.warnings[0]).toContain("Nothing is bought automatically");
  });

  it("refuses an item that is not in the stock list", () => {
    const plan = stockDeductionPlan({
      inventory,
      stockUse: { itemId: "nope", units: 1 },
      outcome: "completed",
    });
    expect(plan.ok).toBe(false);
    expect(plan.errors[0]).toContain("not in the stock list");
  });

  it("refuses an unknown outcome", () => {
    expect(stockDeductionPlan({ inventory, stockUse: use, outcome: "lost" }).ok).toBe(false);
  });
});

describe("lowStockWarnings", () => {
  it("flags stock at or below its reorder level, and only that", () => {
    const warnings = lowStockWarnings([
      { id: "a", name: "A", kind: "sheet", onHandUnits: 20, reorderLevelUnits: 20 },
      { id: "b", name: "B", kind: "sheet", onHandUnits: 21, reorderLevelUnits: 20 },
      { id: "c", name: "C", kind: "roll", onHandUnits: 0 },
    ]);
    expect(warnings.map((w) => w.id)).toEqual(["a"]);
    expect(warnings[0].message).toContain("Nothing is bought automatically");
  });
});
