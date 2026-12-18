// ST-24 / ST-25: Persistent Free Design projects, crash recovery, portable bundles,
// content-hashed local assets with reference checks, and versioned reusable templates.

import { storeLoadChecked, storeSave } from "./storage.js";
import {
  DESIGN_SCHEMA_VERSION,
  createBlankDesign,
  createLayer,
  makeDesignId,
  sanitizeSvgMarkup,
  validateDesignDocument,
} from "./freeDesignDoc.js";

export const FREE_STORE_KEYS = Object.freeze({
  projects: "babin_v2_free_designs",
  assets: "babin_v2_free_assets",
  templates: "babin_v2_free_templates",
  recovery: "babin_v2_free_recovery",
});

export const FREE_SIZE_PRESETS = Object.freeze([
  { id: "sq-40", name: "Square Standard (Default)", widthMm: 40, heightMm: 40, shape: "rounded", stock: "A4 / Roll" },
  { id: "sq-60", name: "Square Large", widthMm: 60, heightMm: 60, shape: "rounded", stock: "A4 / A3" },
  { id: "circle-40", name: "Round Badge 40 mm", widthMm: 40, heightMm: 40, shape: "ellipse", stock: "A4 / Roll" },
  { id: "cam-70x30", name: "Camera / Light 70×30", widthMm: 70, heightMm: 30, shape: "rounded", stock: "A4 / Roll" },
  { id: "case-100x50", name: "Flight Case 100×50", widthMm: 100, heightMm: 50, shape: "rounded", stock: "A4 / A3" },
  { id: "cable-98x15", name: "Cable Wrap 98×15", widthMm: 98, heightMm: 15, shape: "rect", stock: "A4 / Roll" },
  { id: "rack-80x25", name: "Rack / Shelf 80×25", widthMm: 80, heightMm: 25, shape: "rect", stock: "A4 / Thermal" },
  { id: "mini-25x25", name: "Mini Asset 25×25", widthMm: 25, heightMm: 25, shape: "rounded", stock: "Roll / Thermal" },
]);

export const BUILT_IN_FREE_TEMPLATES = Object.freeze([
  {
    id: "tpl-blank-40",
    family: "Creative",
    name: "Blank Square (40×40 mm)",
    version: 1,
    doc: createBlankDesign({
      id: "tpl-blank-40",
      name: "Blank Square 40×40",
      widthMm: 40,
      heightMm: 40,
      shape: "rounded",
    }),
  },
  {
    id: "tpl-brand-sq40",
    family: "Branding",
    name: "Babin Rentals Square Brand (40×40 mm)",
    version: 1,
    doc: createBlankDesign({
      id: "tpl-brand-sq40",
      name: "Babin Rentals Square",
      widthMm: 40,
      heightMm: 40,
      shape: "rounded",
      layers: [
        createLayer("logo", { id: "b1", name: "Babin Logo", xMm: 7, yMm: 4, widthMm: 26, heightMm: 11 }),
        createLayer("qr", {
          id: "b2",
          name: "Website QR",
          xMm: 13,
          yMm: 17,
          widthMm: 14,
          heightMm: 14,
          payload: "https://babinrentals.com",
        }),
        createLayer("text", {
          id: "b3",
          name: "Website",
          xMm: 3,
          yMm: 33,
          widthMm: 34,
          heightMm: 4.5,
          text: "babinrentals.com",
          fontSizePt: 7,
          align: "center",
        }),
      ],
    }),
  },
  {
    id: "tpl-ops-tested",
    family: "Operations",
    name: "Tested & Ready to Rent (50×25 mm)",
    version: 1,
    doc: createBlankDesign({
      id: "tpl-ops-tested",
      name: "Tested & Ready",
      widthMm: 50,
      heightMm: 25,
      shape: "rounded",
      background: "#ECFDF5",
      layers: [
        createLayer("shape", {
          id: "o1",
          name: "Header Band",
          shapeKind: "rect",
          xMm: 0,
          yMm: 0,
          widthMm: 50,
          heightMm: 8,
          fill: "#059669",
          stroke: "none",
          strokeWidthMm: 0,
        }),
        createLayer("text", {
          id: "o2",
          name: "Status Title",
          xMm: 3,
          yMm: 1.5,
          widthMm: 44,
          heightMm: 5,
          text: "TESTED · READY TO RENT",
          color: "#FFFFFF",
          fontSizePt: 8.5,
          align: "center",
        }),
        createLayer("variable", {
          id: "o3",
          name: "Date",
          xMm: 3,
          yMm: 10.5,
          widthMm: 28,
          heightMm: 5,
          token: "{{date}}",
          text: "Date: {{date}}",
          fontSizePt: 7.5,
        }),
        createLayer("logo", { id: "o4", name: "Babin Logo", xMm: 3, yMm: 17, widthMm: 18, heightMm: 6 }),
      ],
    }),
  },
  {
    id: "tpl-ops-repair",
    family: "Operations",
    name: "Needs Repair / Quarantine (50×25 mm)",
    version: 1,
    doc: createBlankDesign({
      id: "tpl-ops-repair",
      name: "Needs Repair",
      widthMm: 50,
      heightMm: 25,
      shape: "rounded",
      background: "#FEF2F2",
      layers: [
        createLayer("shape", {
          id: "r1",
          name: "Alert Band",
          shapeKind: "rect",
          xMm: 0,
          yMm: 0,
          widthMm: 50,
          heightMm: 8,
          fill: "#DC2626",
          stroke: "none",
          strokeWidthMm: 0,
        }),
        createLayer("text", {
          id: "r2",
          name: "Alert Text",
          xMm: 3,
          yMm: 1.5,
          widthMm: 44,
          heightMm: 5,
          text: "DO NOT RENT · REPAIR",
          color: "#FFFFFF",
          fontSizePt: 8.5,
          align: "center",
        }),
        createLayer("variable", {
          id: "r3",
          name: "Item SKU",
          xMm: 3,
          yMm: 10.5,
          widthMm: 44,
          heightMm: 5,
          token: "{{sku}}",
          text: "SKU: {{sku}}",
          fontSizePt: 8,
        }),
        createLayer("text", {
          id: "r4",
          name: "Note",
          xMm: 3,
          yMm: 17,
          widthMm: 44,
          heightMm: 5,
          text: "Check with Tech Bench",
          fontSizePt: 7,
          color: "#991B1B",
        }),
      ],
    }),
  },
  {
    id: "tpl-safety-fragile",
    family: "Safety",
    name: "Fragile / Optical Glass (70×30 mm)",
    version: 1,
    doc: createBlankDesign({
      id: "tpl-safety-fragile",
      name: "Fragile Optical Gear",
      widthMm: 70,
      heightMm: 30,
      shape: "rounded",
      background: "#FEFCE8",
      layers: [
        createLayer("shape", {
          id: "s1",
          name: "Border",
          shapeKind: "rounded",
          xMm: 1.5,
          yMm: 1.5,
          widthMm: 67,
          heightMm: 27,
          fill: "none",
          stroke: "#B45309",
          strokeWidthMm: 0.7,
          cornerRadiusMm: 2,
        }),
        createLayer("text", {
          id: "s2",
          name: "Warning",
          xMm: 4,
          yMm: 5,
          widthMm: 62,
          heightMm: 8,
          text: "FRAGILE · HANDLE WITH CARE",
          color: "#92400E",
          fontSizePt: 11,
          align: "center",
        }),
        createLayer("text", {
          id: "s3",
          name: "Subtext",
          xMm: 4,
          yMm: 14.5,
          widthMm: 62,
          heightMm: 5,
          text: "Precision Cinema Optics — Keep Dry",
          color: "#78350F",
          fontSizePt: 7.5,
          align: "center",
        }),
        createLayer("logo", { id: "s4", name: "Babin Logo", xMm: 25, yMm: 21, widthMm: 20, heightMm: 6.5 }),
      ],
    }),
  },
  {
    id: "tpl-loc-rack",
    family: "Location",
    name: "Warehouse Rack / Shelf (80×25 mm)",
    version: 1,
    doc: createBlankDesign({
      id: "tpl-loc-rack",
      name: "Rack Location",
      kind: "location-template",
      widthMm: 80,
      heightMm: 25,
      shape: "rect",
      layers: [
        createLayer("logo", { id: "l1", name: "Babin Logo", xMm: 3, yMm: 3, widthMm: 16, heightMm: 6.5 }),
        createLayer("variable", {
          id: "l2",
          name: "Location Code",
          xMm: 3,
          yMm: 10.5,
          widthMm: 52,
          heightMm: 11,
          token: "{{location}}",
          text: "{{location}}",
          fontSizePt: 16,
          fontWeight: 800,
        }),
        createLayer("qr", {
          id: "l3",
          name: "Shelf QR",
          xMm: 59,
          yMm: 3.5,
          widthMm: 18,
          heightMm: 18,
          payload: "{{location}}",
        }),
      ],
    }),
  },
  {
    id: "tpl-equip-custom",
    family: "Equipment",
    name: "Equipment Kit Sticker (70×30 mm)",
    version: 1,
    doc: createBlankDesign({
      id: "tpl-equip-custom",
      name: "Equipment Kit",
      kind: "equipment-template",
      widthMm: 70,
      heightMm: 30,
      shape: "rounded",
      layers: [
        createLayer("logo", { id: "e1", name: "Babin Logo", xMm: 3, yMm: 9, widthMm: 16, heightMm: 12 }),
        createLayer("variable", {
          id: "e2",
          name: "Equipment Name",
          xMm: 21,
          yMm: 5,
          widthMm: 28,
          heightMm: 9,
          token: "{{name}}",
          text: "{{name}}",
          fontSizePt: 8.5,
          fontWeight: 700,
        }),
        createLayer("variable", {
          id: "e3",
          name: "SKU",
          xMm: 21,
          yMm: 15,
          widthMm: 28,
          heightMm: 6,
          token: "{{sku}}",
          text: "{{sku}}",
          fontSizePt: 9,
          fontWeight: 800,
        }),
        createLayer("text", {
          id: "e4",
          name: "Site",
          xMm: 21,
          yMm: 22.5,
          widthMm: 28,
          heightMm: 4,
          text: "babinrentals.com",
          fontSizePt: 6.5,
          color: "#4B5563",
        }),
        createLayer("qr", {
          id: "e5",
          name: "Product QR",
          xMm: 51,
          yMm: 6.5,
          widthMm: 16,
          heightMm: 16,
          payload: "{{url}}",
        }),
      ],
    }),
  },
]);

/** Instantiates a template into a brand-new independent project copy (never mutates the template). */
export function instantiateTemplate(template, overrides = {}) {
  const source = template?.doc ? template.doc : template;
  const clone = JSON.parse(JSON.stringify(source));
  const now = new Date().toISOString();
  return createBlankDesign({
    ...clone,
    id: makeDesignId("proj"),
    name: overrides.name || `${clone.name || "Untitled"}`,
    templateOriginId: template?.id || source?.id || null,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    archived: false,
    layers: (clone.layers || []).map((l) => ({ ...l, id: makeDesignId("lyr") })),
    ...overrides,
  });
}

export function duplicateProject(doc) {
  const clone = JSON.parse(JSON.stringify(doc));
  const now = new Date().toISOString();
  return {
    ...clone,
    id: makeDesignId("proj"),
    name: `${doc.name || "Untitled"} (Copy)`,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    archived: false,
    layers: (clone.layers || []).map((l) => ({ ...l, id: makeDesignId("lyr") })),
  };
}

/** Deterministic FNV-1a content hash for local asset deduplication. */
export function hashAssetContent(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `ast-${(h >>> 0).toString(16).padStart(8, "0")}-${s.length.toString(36)}`;
}

/**
 * Stores an SVG picture as a percent-encoded data URL of its sanitised markup. The input payload is base64 (what
 * FileReader.readAsDataURL writes, with UTF-8 bytes) or percent-encoded text.
 */
function sanitizedSvgDataUrl(dataUrl) {
  const comma = dataUrl.indexOf(",");
  let markup = dataUrl;
  if (comma >= 0) {
    const payload = dataUrl.slice(comma + 1);
    if (/;base64$/i.test(dataUrl.slice(0, comma))) {
      try {
        markup = new TextDecoder("utf-8").decode(Uint8Array.from(atob(payload), (ch) => ch.charCodeAt(0)));
      } catch {
        // Malformed base64 has no readable markup. Store an empty picture rather than throw out of the import.
        markup = "";
      }
    } else {
      markup = decodeURIComponent(payload);
    }
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitizeSvgMarkup(markup))}`;
}

export function addAssetDedup(assets, { name, mimeType, dataUrl, naturalWidth = 0, naturalHeight = 0 }) {
  let safeUrl = String(dataUrl || "");
  if (mimeType === "image/svg+xml" || safeUrl.startsWith("data:image/svg+xml")) {
    safeUrl = sanitizedSvgDataUrl(safeUrl);
  }
  const hash = hashAssetContent(safeUrl);
  const existing = assets.find((a) => a.hash === hash);
  if (existing) return { assets, asset: existing, deduplicated: true };
  const asset = {
    id: makeDesignId("asset"),
    hash,
    name: String(name || "Image Asset").trim(),
    mimeType: mimeType || "image/png",
    dataUrl: safeUrl,
    naturalWidth,
    naturalHeight,
    createdAt: new Date().toISOString(),
  };
  return { assets: [asset, ...assets], asset, deduplicated: false };
}

export function findAssetReferences(assetId, projects = [], templates = []) {
  const refs = [];
  for (const p of projects) {
    if ((p.layers || []).some((l) => l.assetId === assetId)) {
      refs.push({ kind: "project", id: p.id, name: p.name });
    }
  }
  for (const t of templates) {
    const d = t.doc || t;
    if ((d.layers || []).some((l) => l.assetId === assetId)) {
      refs.push({ kind: "template", id: t.id, name: t.name });
    }
  }
  return refs;
}

export function exportProjectBundle(doc, assets = []) {
  const usedIds = new Set((doc.layers || []).map((l) => l.assetId).filter(Boolean));
  const bundledAssets = assets.filter((a) => usedIds.has(a.id));
  return JSON.stringify(
    {
      bundleVersion: 1,
      schemaVersion: doc.schemaVersion || DESIGN_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      document: doc,
      assets: bundledAssets,
    },
    null,
    2
  );
}

export function importProjectBundle(rawText) {
  let parsed;
  try {
    parsed = typeof rawText === "string" ? JSON.parse(rawText) : rawText;
  } catch {
    return { ok: false, errors: ["Invalid JSON file."] };
  }
  const doc = parsed?.document || parsed;
  const check = validateDesignDocument(doc);
  if (!check.ok) {
    return { ok: false, readOnly: check.readOnly, errors: check.errors };
  }
  const importedAssets = Array.isArray(parsed?.assets)
    ? parsed.assets.map((a) => ({
        ...a,
        dataUrl:
          a.mimeType === "image/svg+xml" && typeof a.dataUrl === "string" ? sanitizedSvgDataUrl(a.dataUrl) : a.dataUrl,
      }))
    : [];
  return {
    ok: true,
    readOnly: check.readOnly,
    document: { ...doc, id: makeDesignId("proj"), updatedAt: new Date().toISOString() },
    assets: importedAssets,
    errors: [],
  };
}

export async function loadFreeDesignState() {
  const [projRes, assetRes, tplRes, recRes] = await Promise.all([
    storeLoadChecked(FREE_STORE_KEYS.projects),
    storeLoadChecked(FREE_STORE_KEYS.assets),
    storeLoadChecked(FREE_STORE_KEYS.templates),
    storeLoadChecked(FREE_STORE_KEYS.recovery),
  ]);
  // storeLoadChecked answers { ok, value, error }. A store that could not be read is not an empty one:
  // `ok` is false then, and the caller must not save over it.
  return {
    ok: Boolean(projRes?.ok && assetRes?.ok && tplRes?.ok && recRes?.ok),
    projects: Array.isArray(projRes?.value) ? projRes.value : [],
    assets: Array.isArray(assetRes?.value) ? assetRes.value : [],
    customTemplates: Array.isArray(tplRes?.value) ? tplRes.value : [],
    recovery: recRes?.value && typeof recRes.value === "object" ? recRes.value : null,
  };
}

export async function saveFreeProjects(projects) {
  return storeSave(FREE_STORE_KEYS.projects, projects);
}

export async function saveFreeAssets(assets) {
  return storeSave(FREE_STORE_KEYS.assets, assets);
}

export async function saveFreeTemplates(templates) {
  return storeSave(FREE_STORE_KEYS.templates, templates);
}

export async function saveFreeRecovery(doc) {
  return storeSave(FREE_STORE_KEYS.recovery, doc);
}
