import reference from "../../Sticker size.md?raw";
import { TEMPLATES } from "../config/tokens.js";

const sizes = {
  micro: { widthMm: 20, heightMm: 5, templateId: null, pattern: /^5mm x 20mm \(approx 0\.2" x 0\.8"\)$/ },
  small: { widthMm: 38, heightMm: 19, templateId: "t2", pattern: /^1\.5" x 0\.75" \(approx 38mm x 19mm\)$/ },
  medium: { widthMm: 51, heightMm: 19, templateId: null, pattern: /^2\.0" x 0\.75" \(approx 51mm x 19mm\)$/ },
  large: { widthMm: 51, heightMm: 25, templateId: "t2x", pattern: /^2\.0" x 1\.0" \(approx 51mm x 25mm\)$/ },
};

export function normalizeProductName(value) {
  return typeof value === "string" ? value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() : "";
}

// Advisory only: never alters an item, its selected template, SKU, queue or print history.
export function buildSizeRecommendationIndex(markdown) {
  const index = new Map();
  const lines = String(markdown ?? "").split(/\r?\n/);
  const start = lines.findIndex((line) => /^name\s+Category\s+Recommended Sticker Size$/.test(line.trim()));
  const end = lines.findIndex((line, i) => i > start && line.trim().startsWith("Thermal roll sizes"));
  if (start < 0 || end < 0) return index;
  for (const raw of lines.slice(start + 1, end)) {
    const line = raw.trim();
    if (!line) continue;
    const columns = raw.split("\t").map((column) => column.trim());
    const explicit = columns.length === 3 && Object.hasOwn(sizes, columns[1]);
    // Tabular rows have authoritative column boundaries. Keep the conservative parser for legacy space-only rows.
    const match = explicit ? null : line.match(/^(.+?)\s+(micro|small|medium|large)\s+(.+)$/);
    const incomplete = line.match(/^(.+?)\s+(micro|small|medium|large)$/);
    const name = explicit ? columns[0] : (match?.[1] ?? incomplete?.[1] ?? line);
    const key = normalizeProductName(name);
    if (!key) continue;
    const category = explicit ? columns[1] : match?.[2];
    const value = explicit ? columns[2] : match?.[3];
    const valid = category && sizes[category].pattern.test(value);
    const current = index.get(key);
    if (!valid || current?.status === "review" || (current && current.category !== category)) {
      index.set(key, { status: "review" });
    } else {
      const { widthMm, heightMm, templateId } = sizes[category];
      const template = templateId ? TEMPLATES[templateId] : null;
      const exact = template?.w === widthMm && template?.h === heightMm ? templateId : null;
      index.set(key, { status: "advisory", category, widthMm, heightMm, templateId: exact });
    }
  }
  return index;
}

const catalog = buildSizeRecommendationIndex(reference);

export function productSizeRecommendation(name, index = catalog) {
  const result = index.get(normalizeProductName(name));
  return result ? { ...result } : null;
}

/** Advisory fit only. The existing placement checks remain authoritative. */
export function assessReferenceFit(recommendation, { widthMm, heightMm, placementOk } = {}) {
  if (!recommendation) return null;
  if (recommendation.status !== "advisory") return "review";
  if (!recommendation.templateId) return "no-preset";
  if (!Number.isFinite(widthMm) || !Number.isFinite(heightMm) || widthMm <= 0 || heightMm <= 0) return "measure";
  if (placementOk !== true) return "blocked";
  if (recommendation.widthMm > widthMm || recommendation.heightMm > heightMm) return "not-fit";
  return "candidate";
}
