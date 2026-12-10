// ST-14: read-only synthetic/catalog preview. Never queues, prints, or writes to Rental OS.
import { TEMPLATES, suggestTemplate, labelQrValue } from "../config/tokens.js";

export const LABEL_CATALOG_SCHEMA = "babin.label-catalog.v1";
export const MAX_CATALOG_ROWS = 500;
export const MAX_CATALOG_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(["equipment", "kit", "accessory", "rack", "warehouse"]);
const ASSET_TYPES = new Set(["equipment", "kit", "accessory"]);
const PARENTS = {
  equipment: new Set(["kit", "rack", "warehouse"]),
  kit: new Set(["rack", "warehouse"]),
  accessory: new Set(["equipment", "kit"]),
  rack: new Set(["warehouse"]),
  warehouse: new Set(),
};
const norm = (s) => s.toUpperCase();
function field(value, name, max = 118) {
  if (
    typeof value !== "string" ||
    !value ||
    value !== value.trim() ||
    value.length > max ||
    /[\x00-\x1f\x7f]/.test(value)
  ) {
    throw new Error("Invalid " + name);
  }
  return value;
}
function locationCode(type, id) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id)) throw new Error("Invalid location ID");
  // PROPOSAL ONLY. The preview never makes this an active scanner namespace.
  return "LOC:" + type.toUpperCase() + ":" + id;
}
function templateFor(row) {
  if (row.type === "kit" || row.type === "rack" || row.type === "warehouse") return "t4";
  if (row.type === "accessory") return "t2x"; // 25 mm high; existing QR defaults remain intact.
  return suggestTemplate(row.category, row.name);
}
export function previewLabelCatalog(text) {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > MAX_CATALOG_BYTES)
    throw new Error("Invalid or oversized catalog");
  const data = JSON.parse(text);
  if (data?.schema !== LABEL_CATALOG_SCHEMA || !Array.isArray(data.rows) || data.rows.length > MAX_CATALOG_ROWS)
    throw new Error("Invalid catalog schema or row count");
  const byId = new Map(),
    codes = new Set();
  const rows = data.rows.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || !TYPES.has(raw.type))
      throw new Error("Unknown label type");
    const type = raw.type,
      id = field(raw.id, "record ID"),
      name = field(raw.name, "display name", 160);
    const category = raw.category == null ? "" : field(raw.category, "category", 80);
    const parentId = raw.parent_id == null ? null : field(raw.parent_id, "parent ID");
    const isAsset = ASSET_TYPES.has(type);
    if (!isAsset && raw.asset_tag != null) throw new Error("Location must not carry an equipment asset tag");
    const code = isAsset ? field(raw.asset_tag, "asset tag") : locationCode(type, id);
    if (byId.has(norm(id)) || codes.has(norm(code))) throw new Error("Duplicate catalog identity or label code");
    const row = {
      id,
      type,
      name,
      category,
      parentId,
      code,
      codeKind: isAsset ? "existing-asset-tag" : "proposed-location-code",
      previewOnly: true,
    };
    byId.set(norm(id), row);
    codes.add(norm(code));
    return row;
  });
  const children = new Map();
  for (const row of rows) {
    if (!row.parentId) {
      if (row.type === "accessory" || row.type === "rack") throw new Error("Required parent is missing");
      continue;
    }
    const parent = byId.get(norm(row.parentId));
    if (!parent || parent.id !== row.parentId || !PARENTS[row.type].has(parent.type))
      throw new Error("Missing or incompatible parent");
    const list = children.get(norm(parent.id)) || [];
    list.push(row);
    children.set(norm(parent.id), list);
  }
  return rows.map((row) => {
    const templateId = templateFor(row);
    const t = TEMPLATES[templateId];
    const parent = row.parentId ? byId.get(norm(row.parentId)) : null;
    return {
      ...row,
      // Only the public identifier is a candidate code; names, relationships and secrets are not encoded.
      code: row.codeKind === "existing-asset-tag" ? labelQrValue(row.code) : row.code,
      templateId,
      sizeMm: { width: t.w, height: t.h },
      parent: parent ? { id: parent.id, name: parent.name, type: parent.type } : null,
      children: (children.get(norm(row.id)) || []).map((child) => ({
        id: child.id,
        name: child.name,
        type: child.type,
      })),
    };
  });
}
