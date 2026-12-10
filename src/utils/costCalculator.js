// ST-19: what a job costs in NPR, and the sheets or rolls it takes from stock.
//
// Pure functions only. Nothing is bought, saved or deducted here: the caller shows the numbers, and applies a
// stock plan only when the operator confirms it.
//
// Rules kept here:
// - Amounts are worked out in whole paisa, so the lines add up exactly to the total.
// - Material is charged by the labels printed: a sheet or roll costs its share of the pack price for each label
//   on it. Failed labels were printed, so they are paid for too.
// - Stock counts whole sheets or rolls: a sheet or roll started for a completed job is taken in full.
// - Each assumption records whether the operator entered it or the module estimated it. An estimated ink cost
//   is never reported as anything else.

import { MAX_LABELS_PER_JOB } from "./jobPlanner.js";

export const CURRENCY = "NPR";
export const DEFAULT_FAILURE_ALLOWANCE = 0.05; // used, and marked estimated, when the operator gives none

export const COST_LIMITS = Object.freeze({
  labels: MAX_LABELS_PER_JOB,
  labelsPerUnit: 10000,
  unitsPerPack: 100000,
  packPriceNpr: 10000000,
  failureAllowance: 0.5,
  inkMlPerUnit: 1000,
  inkPricePerMlNpr: 100000,
  laminationPerUnitNpr: 100000,
  adjustmentNpr: 1000000,
  verifiedLabels: 1000000,
  stockUnits: 1000000,
  wasteUnits: 1000,
  totalNpr: 1000000000,
  textChars: 200,
});

const KINDS = ["sheet", "roll"];
const BASES = ["entered", "estimated"];
const OUTCOMES = ["completed", "cancelled", "failed"];

const isPlain = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const isWhole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isAmount = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const isText = (v, max) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;
const toPaisa = (npr) => Math.round(npr * 100);
const fromPaisa = (paisa) => paisa / 100;
const round2 = (x) => Math.round(x * 100) / 100;
const round3 = (x) => Math.round(x * 1000) / 1000;

const refusedEstimate = (errors) => ({
  ok: false,
  errors,
  currency: CURRENCY,
  basis: null,
  labels: null,
  media: null,
  expectedGoodPerUnit: null,
  units: null,
  stockUse: null,
  lines: [],
  totalNpr: null,
  perPrintedLabel: null,
  costPerVerifiedLabel: null,
  assumptions: [],
  estimated: false,
  warnings: [],
});

const refusedPlan = (errors) => ({
  ok: false,
  errors,
  itemId: null,
  name: null,
  outcome: null,
  fromJobUnits: 0,
  wasteUnits: 0,
  deductUnits: 0,
  nothingDeducted: true,
  onHandBefore: null,
  onHandAfter: null,
  shortBy: 0,
  warnings: [],
  inventoryAfter: null,
});

/** An amount in NPR as text, such as "NPR 1,234.50". Worked in whole paisa, so it never shows a rounding error. */
export function formatNpr(amountNpr) {
  const paisa = toPaisa(amountNpr);
  const abs = Math.abs(paisa);
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${paisa < 0 ? "-" : ""}${CURRENCY} ${whole}.${String(abs % 100).padStart(2, "0")}`;
}

/**
 * NPR per verified label: the total spent over the labels that passed verification. Null when no label has
 * passed yet, so nothing is ever divided by zero.
 */
export function costPerVerifiedLabel(totalNpr, verifiedLabels) {
  if (!isAmount(totalNpr, 0, COST_LIMITS.totalNpr) || !isWhole(verifiedLabels, 1, COST_LIMITS.verifiedLabels))
    return null;
  return fromPaisa(Math.round(toPaisa(totalNpr) / verifiedLabels));
}

/**
 * How many labels have passed verification, read from a deriveHistory() view: labels now verified or applied.
 * It counts labels, not jobs, so a label is never counted twice.
 */
export function verifiedLabelCount(view) {
  let count = 0;
  for (const label of view?.labels?.values?.() ?? []) {
    if (label.status === "verified" || label.status === "applied") count += 1;
  }
  return count;
}

function checkMedia(media, errors) {
  if (!isPlain(media)) {
    errors.push("Choose the label stock: a sheet or a roll.");
    return null;
  }
  const before = errors.length;
  if (!KINDS.includes(media.kind)) errors.push("The label stock must be a sheet or a roll.");
  if (!isText(media.id, COST_LIMITS.textChars)) errors.push("The label stock needs an id.");
  if (!isText(media.name, COST_LIMITS.textChars)) errors.push("The label stock needs a name.");
  if (!isWhole(media.labelsPerUnit, 1, COST_LIMITS.labelsPerUnit)) {
    errors.push(`Labels per sheet or roll must be a whole number from 1 to ${COST_LIMITS.labelsPerUnit}.`);
  }
  if (!isWhole(media.unitsPerPack, 1, COST_LIMITS.unitsPerPack)) {
    errors.push(`Sheets or rolls per pack must be a whole number from 1 to ${COST_LIMITS.unitsPerPack}.`);
  }
  if (!isAmount(media.packPriceNpr, 0, COST_LIMITS.packPriceNpr)) {
    errors.push("The price of one pack must be an amount in NPR, zero or more.");
  }
  if (errors.length > before) return null;
  return {
    id: media.id.trim(),
    name: media.name.trim(),
    kind: media.kind,
    labelsPerUnit: media.labelsPerUnit,
    unitsPerPack: media.unitsPerPack,
    packPriceNpr: media.packPriceNpr,
  };
}

function checkAllowance(value, errors) {
  if (value == null) return { value: DEFAULT_FAILURE_ALLOWANCE, basis: "estimated" };
  if (!isAmount(value, 0, COST_LIMITS.failureAllowance)) {
    errors.push("The failed-label allowance must be from 0 % to 50 %.");
    return null;
  }
  return { value, basis: "entered" };
}

function checkCounts(src, allowance, errors) {
  const requestedGiven = src.labelsRequested != null;
  const printedGiven = src.printedLabels != null;
  if (requestedGiven === printedGiven) {
    errors.push("Give the labels the job must deliver, or the labels printed, but not both.");
    return null;
  }
  if (requestedGiven) {
    if (!isWhole(src.labelsRequested, 1, COST_LIMITS.labels)) {
      errors.push(`Labels to deliver must be a whole number from 1 to ${COST_LIMITS.labels}.`);
      return null;
    }
    // Rounded up to whole labels. The tiny subtraction stops floating-point error adding a label, because
    // some fractions (such as 2 / 0.8) are not exact in binary.
    const printed = Math.ceil(src.labelsRequested / (1 - allowance) - 1e-9);
    return { basis: "planned", requested: src.labelsRequested, printed };
  }
  if (!isWhole(src.printedLabels, 1, COST_LIMITS.labels)) {
    errors.push(`Labels printed must be a whole number from 1 to ${COST_LIMITS.labels}.`);
    return null;
  }
  return { basis: "actual", requested: null, printed: src.printedLabels };
}

function checkVerified(value, errors) {
  if (value == null) return null;
  if (!isWhole(value, 0, COST_LIMITS.verifiedLabels)) {
    errors.push("Verified labels must be a whole number, zero or more.");
    return null;
  }
  return value;
}

function checkInk(ink, errors) {
  if (ink == null) return null;
  if (!isPlain(ink) || !BASES.includes(ink.basis)) {
    errors.push("The ink cost must say whether it is entered or estimated.");
    return null;
  }
  if (
    !isAmount(ink.mlPerUnit, 0, COST_LIMITS.inkMlPerUnit) ||
    !isAmount(ink.pricePerMlNpr, 0, COST_LIMITS.inkPricePerMlNpr)
  ) {
    errors.push("Ink needs millilitres per sheet or roll, and a price per millilitre in NPR, zero or more.");
    return null;
  }
  return { basis: ink.basis, mlPerUnit: ink.mlPerUnit, pricePerMlNpr: ink.pricePerMlNpr };
}

function checkLamination(lamination, errors) {
  if (lamination == null) return null;
  if (!isPlain(lamination) || !isAmount(lamination.pricePerUnitNpr, 0, COST_LIMITS.laminationPerUnitNpr)) {
    errors.push("Lamination needs a price per sheet or roll in NPR, zero or more.");
    return null;
  }
  return { pricePerUnitNpr: lamination.pricePerUnitNpr };
}

function checkAdjustments(list, errors) {
  if (list == null) return [];
  if (!Array.isArray(list)) {
    errors.push("Manual adjustments must be a list.");
    return [];
  }
  const out = [];
  list.forEach((a, i) => {
    if (
      !isPlain(a) ||
      !isText(a.label, COST_LIMITS.textChars) ||
      !isText(a.reason, COST_LIMITS.textChars) ||
      !isAmount(a.amountNpr, -COST_LIMITS.adjustmentNpr, COST_LIMITS.adjustmentNpr)
    ) {
      errors.push(`Adjustment ${i + 1} needs a label, an amount in NPR and a reason.`);
      return;
    }
    out.push({ label: a.label.trim(), reason: a.reason.trim(), amountNpr: a.amountNpr });
  });
  return out;
}

/**
 * The cost of one job. Give the label stock, and either labelsRequested (the good labels the job must deliver;
 * the printed count is worked out with the failed-label allowance) or printedLabels (the labels actually printed,
 * spoiled ones included). Optional: failureAllowance (0 to 0.5), verifiedLabels (a count, for an actual print),
 * ink { basis: "entered" | "estimated", mlPerUnit, pricePerMlNpr }, lamination { pricePerUnitNpr }, and
 * adjustments [{ label, amountNpr, reason }]. Never throws: a bad input comes back as { ok: false, errors }.
 */
export function estimateCost(input = {}) {
  const src = isPlain(input) ? input : {};
  const errors = [];
  const media = checkMedia(src.media, errors);
  const allowance = checkAllowance(src.failureAllowance, errors);
  const counts = checkCounts(src, allowance?.value ?? DEFAULT_FAILURE_ALLOWANCE, errors);
  const verified = checkVerified(src.verifiedLabels, errors);
  const ink = checkInk(src.ink, errors);
  const lamination = checkLamination(src.lamination, errors);
  const adjustments = checkAdjustments(src.adjustments, errors);
  if (counts?.basis === "planned" && verified != null)
    errors.push("Verified labels only apply to labels already printed.");
  if (counts?.basis === "actual" && verified != null && verified > counts.printed) {
    errors.push("More labels are marked verified than were printed.");
  }
  if (errors.length > 0 || !media || !allowance || !counts) return refusedEstimate(errors);

  const printed = counts.printed;
  const perUnit = media.labelsPerUnit;
  const lines = [
    {
      kind: "material",
      name: media.name,
      basis: "entered",
      estimated: false,
      quantity: round3(printed / perUnit),
      unit: media.kind,
      unitCostNpr: round2(media.packPriceNpr / media.unitsPerPack),
      amountNpr: fromPaisa(Math.round((media.packPriceNpr * 100 * printed) / (perUnit * media.unitsPerPack))),
    },
  ];
  if (ink) {
    lines.push({
      kind: "ink",
      name: "Ink",
      basis: ink.basis,
      estimated: ink.basis === "estimated",
      quantity: round3(printed / perUnit),
      unit: media.kind,
      unitCostNpr: round2(ink.mlPerUnit * ink.pricePerMlNpr),
      amountNpr: fromPaisa(Math.round((ink.mlPerUnit * ink.pricePerMlNpr * 100 * printed) / perUnit)),
    });
  }
  if (lamination) {
    lines.push({
      kind: "lamination",
      name: "Lamination",
      basis: "entered",
      estimated: false,
      quantity: round3(printed / perUnit),
      unit: media.kind,
      unitCostNpr: round2(lamination.pricePerUnitNpr),
      amountNpr: fromPaisa(Math.round((lamination.pricePerUnitNpr * 100 * printed) / perUnit)),
    });
  }
  for (const a of adjustments) {
    lines.push({
      kind: "adjustment",
      name: a.label,
      reason: a.reason,
      basis: "entered",
      estimated: false,
      quantity: null,
      unit: null,
      unitCostNpr: null,
      amountNpr: fromPaisa(Math.round(a.amountNpr * 100)),
    });
  }

  const paisaOf = (line) => toPaisa(line.amountNpr);
  const totalPaisa = lines.reduce((sum, line) => sum + paisaOf(line), 0);
  const totalNpr = fromPaisa(totalPaisa);
  const kindPaisa = (kinds) => lines.filter((l) => kinds.includes(l.kind)).reduce((sum, l) => sum + paisaOf(l), 0);
  const perPrinted = (paisa) => fromPaisa(Math.round(paisa / printed));
  const perPrintedLabel = {
    materialNpr: perPrinted(kindPaisa(["material"])),
    inkNpr: perPrinted(kindPaisa(["ink"])),
    laminationNpr: perPrinted(kindPaisa(["lamination"])),
    adjustmentsNpr: perPrinted(kindPaisa(["adjustment"])),
    totalNpr: perPrinted(totalPaisa),
  };

  let perVerified = null;
  if (counts.basis === "planned") {
    perVerified = {
      npr: costPerVerifiedLabel(totalNpr, counts.requested),
      basis: "planned",
      denominator: counts.requested,
    };
  } else if (verified != null && verified > 0) {
    perVerified = {
      npr: costPerVerifiedLabel(totalNpr, verified),
      basis: "verified",
      denominator: verified,
    };
  }

  const assumptions = [
    { key: "labelsPerUnit", label: `Labels per ${media.kind}`, value: perUnit, basis: "entered" },
    {
      key: "packPriceNpr",
      label: "Price of one pack (NPR)",
      value: media.packPriceNpr,
      basis: "entered",
    },
    {
      key: "unitsPerPack",
      label: `${media.kind === "sheet" ? "Sheets" : "Rolls"} per pack`,
      value: media.unitsPerPack,
      basis: "entered",
    },
    {
      key: "failureAllowance",
      label: "Failed-label allowance",
      value: allowance.value,
      basis: allowance.basis,
    },
  ];
  if (ink) {
    assumptions.push({
      key: "ink",
      label: `Ink per ${media.kind} (NPR)`,
      value: round2(ink.mlPerUnit * ink.pricePerMlNpr),
      basis: ink.basis,
    });
  }
  if (lamination) {
    assumptions.push({
      key: "lamination",
      label: `Lamination per ${media.kind} (NPR)`,
      value: lamination.pricePerUnitNpr,
      basis: "entered",
    });
  }

  const warnings = [];
  if (allowance.basis === "estimated") {
    warnings.push(
      `No failed-label allowance was entered, so ${Math.round(DEFAULT_FAILURE_ALLOWANCE * 100)} % is used as an estimate.`
    );
  }
  if (ink?.basis === "estimated") warnings.push("The ink cost is an estimate, not an entered figure.");
  if (counts.basis === "actual" && verified == null) {
    warnings.push("No verified count was given, so the cost per verified label is not worked out.");
  }
  if (counts.basis === "actual" && verified === 0) {
    warnings.push("No label has passed verification yet, so the cost per verified label is not worked out.");
  }

  return {
    ok: true,
    errors: [],
    currency: CURRENCY,
    basis: counts.basis,
    labels: { requested: counts.requested, printed, verified: verified ?? null },
    media: {
      id: media.id,
      name: media.name,
      kind: media.kind,
      labelsPerUnit: perUnit,
      unitsPerPack: media.unitsPerPack,
      packPriceNpr: media.packPriceNpr,
    },
    expectedGoodPerUnit: round3(perUnit * (1 - allowance.value)),
    units: { exact: round3(printed / perUnit), whole: Math.ceil(printed / perUnit) },
    stockUse: { itemId: media.id, kind: media.kind, units: Math.ceil(printed / perUnit) },
    lines,
    totalNpr,
    perPrintedLabel,
    costPerVerifiedLabel: perVerified,
    assumptions,
    estimated: assumptions.some((a) => a.basis === "estimated"),
    warnings,
  };
}

/** Stock at or below its reorder level. It only warns: nothing is bought automatically. */
export function lowStockWarnings(inventory = []) {
  const items = Array.isArray(inventory) ? inventory : [];
  return items
    .filter(
      (i) =>
        isPlain(i) &&
        Number.isInteger(i.onHandUnits) &&
        Number.isInteger(i.reorderLevelUnits) &&
        i.onHandUnits <= i.reorderLevelUnits
    )
    .map((i) => ({
      id: i.id,
      name: i.name,
      kind: i.kind,
      onHandUnits: i.onHandUnits,
      reorderLevelUnits: i.reorderLevelUnits,
      message: `Low stock: ${i.name} has ${i.onHandUnits} on hand, and the warning level is ${i.reorderLevelUnits}. Nothing is bought automatically.`,
    }));
}

/**
 * What a job takes from stock. A completed job takes the sheets or rolls it used. A cancelled or failed job takes
 * nothing, unless the operator confirms waste, which is then taken. Stock never goes below zero: a shortfall is
 * reported instead. The stock list passed in is not changed; the new one comes back as inventoryAfter.
 */
export function stockDeductionPlan({
  inventory = [],
  stockUse = null,
  outcome = "completed",
  confirmedWasteUnits = 0,
} = {}) {
  const errors = [];
  if (!Array.isArray(inventory)) errors.push("The stock list must be a list.");
  const items = Array.isArray(inventory) ? inventory : [];
  const seen = new Set();
  for (const item of items) {
    if (
      !isPlain(item) ||
      !isText(item.id, COST_LIMITS.textChars) ||
      !isText(item.name, COST_LIMITS.textChars) ||
      !KINDS.includes(item.kind) ||
      !isWhole(item.onHandUnits, 0, COST_LIMITS.stockUnits)
    ) {
      errors.push("Each stock item needs an id, a name, a kind (sheet or roll) and a whole number on hand.");
      continue;
    }
    if (seen.has(item.id)) errors.push(`The stock item ${item.id} is listed twice.`);
    seen.add(item.id);
  }
  const useGiven =
    isPlain(stockUse) &&
    isText(stockUse.itemId, COST_LIMITS.textChars) &&
    isWhole(stockUse.units, 0, COST_LIMITS.stockUnits);
  if (!useGiven) errors.push("Say which stock item the job uses, and how many sheets or rolls.");
  if (!OUTCOMES.includes(outcome)) errors.push("The outcome must be completed, cancelled or failed.");
  if (!isWhole(confirmedWasteUnits, 0, COST_LIMITS.wasteUnits)) {
    errors.push(`Confirmed waste must be a whole number from 0 to ${COST_LIMITS.wasteUnits}.`);
  }
  const item = useGiven ? items.find((i) => isPlain(i) && i.id === stockUse.itemId) : undefined;
  if (useGiven && !item) errors.push(`${stockUse.itemId} is not in the stock list.`);
  if (errors.length > 0) return refusedPlan(errors);

  const fromJob = outcome === "completed" ? stockUse.units : 0;
  const deductUnits = fromJob + confirmedWasteUnits;
  const before = item.onHandUnits;
  const after = Math.max(0, before - deductUnits);
  const shortBy = Math.max(0, deductUnits - before);
  const inventoryAfter = items.map((i) => (i.id === item.id ? { ...i, onHandUnits: after } : { ...i }));
  const warnings = [];
  if (shortBy > 0) warnings.push(`Not enough ${item.name} on hand: ${shortBy} short. Stock is left at zero.`);
  for (const w of lowStockWarnings(inventoryAfter)) {
    if (w.id === item.id) warnings.push(w.message);
  }
  return {
    ok: true,
    errors: [],
    itemId: item.id,
    name: item.name,
    outcome,
    fromJobUnits: fromJob,
    wasteUnits: confirmedWasteUnits,
    deductUnits,
    nothingDeducted: deductUnits === 0,
    onHandBefore: before,
    onHandAfter: after,
    shortBy,
    warnings,
    inventoryAfter,
  };
}

// A text cell that starts with = + - @ or a tab would run as a formula in a spreadsheet, so it gets an apostrophe.
function csvCell(value) {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The estimate as CSV: one row per line, then the total, the cost per label and each assumption with its basis.
 * Returns an empty string for an estimate that was refused.
 */
export function costEstimateCsv(estimate) {
  if (!estimate?.ok) return "";
  const rows = [["section", "item", "basis", "quantity", "unit", "unit_cost_npr", "amount_npr", "reason"]];
  for (const l of estimate.lines) {
    rows.push([l.kind, l.name, l.basis, l.quantity, l.unit, l.unitCostNpr, l.amountNpr, l.reason ?? ""]);
  }
  rows.push(["total", "Total", "", "", "", "", estimate.totalNpr, ""]);
  const per = estimate.costPerVerifiedLabel;
  if (per) {
    const name = per.basis === "verified" ? "Cost per verified label" : "Expected cost per label to deliver";
    rows.push(["per_label", name, per.basis, per.denominator, "label", per.npr, "", ""]);
  }
  for (const a of estimate.assumptions) {
    rows.push(["assumption", a.label, a.basis, a.value, "", "", "", ""]);
  }
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
