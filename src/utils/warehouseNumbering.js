import { normalizeSku } from "./importUtils.js";
import { manualLabelProblems } from "./manualLabels.js";

export const MAX_WAREHOUSE_BATCH = 100;

const cleanPart = (v, max = 30) =>
  String(v ?? "")
    .trim()
    .slice(0, max);

/**
 * Generates a bounded, validated preview of hierarchical Rack & Shelf / Bin labels.
 * Local label codes never create or register locations in Rental OS.
 */
export function buildWarehouseBatch(config = {}, { items = [], savedLabels = [] } = {}) {
  const warehouse = cleanPart(config.warehouse, 24);
  const rack = cleanPart(config.rack, 24);
  const shelf = cleanPart(config.shelf, 24);
  const bin = cleanPart(config.bin, 24);
  const prefix = cleanPart(config.prefix || "LOC-", 30);
  const badge = cleanPart(config.badge || "RACK", 18);
  const titlePrefix = cleanPart(config.titlePrefix, 40);
  const start = Number(config.start ?? 1);
  const end = Number(config.end ?? 1);
  const padding = Math.min(4, Math.max(1, Number(config.padding ?? 2)));

  if (!prefix) return { ok: false, error: "Enter a code prefix (for example LOC-RACK-A-).", entries: [], warnings: [] };
  // Safe integers only: above 2^53 the counter cannot step (n + 1 === n), so the loop below would never end.
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start) {
    return { ok: false, error: "Start and end must be whole numbers with end ≥ start.", entries: [], warnings: [] };
  }
  const count = end - start + 1;
  if (count > MAX_WAREHOUSE_BATCH) {
    return {
      ok: false,
      error: `Limit bulk warehouse numbering to ${MAX_WAREHOUSE_BATCH} labels per batch.`,
      entries: [],
      warnings: [],
    };
  }

  const savedCodes = new Set(savedLabels.map((l) => normalizeSku(l.code)));
  const hierarchyParts = [warehouse, rack, shelf, bin].filter(Boolean);
  const entries = [];
  const warnings = [];
  const errors = [];

  for (let n = start; n <= end; n++) {
    const seq = String(n).padStart(padding, "0");
    const code = `${prefix}${seq}`;
    const baseTitle = titlePrefix || hierarchyParts.join(" · ") || "LOCATION";
    const title = `${baseTitle} ${seq}`.trim();
    const problems = manualLabelProblems({ title, code, badge }, { qty: 1, items });
    if (problems.length) {
      errors.push(`${code}: ${problems[0]}`);
    }
    if (savedCodes.has(normalizeSku(code))) {
      warnings.push(`${code} matches an existing saved manual label.`);
    }
    entries.push({
      title,
      code,
      badge,
      hierarchy: {
        ...(warehouse ? { warehouse } : {}),
        ...(rack ? { rack } : {}),
        ...(shelf ? { shelf } : {}),
        ...(bin ? { bin } : {}),
      },
    });
  }

  if (errors.length) {
    return { ok: false, error: errors[0], entries, warnings };
  }
  return { ok: true, error: "", entries, warnings };
}
