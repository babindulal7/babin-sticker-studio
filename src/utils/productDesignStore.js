import { TEMPLATES } from "../config/tokens.js";
import { batchKey } from "./designerBatch.js";
import { artworkTemplateSupported, snapshotArtwork } from "./layoutArtwork.js";
import { normalizeQrDesignConfig } from "./qrIdentity.js";

const VERSION = 1;
const MAX_ROWS = 2000;
const MAX_BYTES = 2000000;
const fail = () => {
  throw Error("Invalid or unsupported saved product designs.");
};
const oneOf = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
const validIdentity = (v) => typeof v === "string" && v.length > 0 && v.length <= 200 && !/[\x00-\x1f\x7f]/.test(v);

function cleanDraft(draft) {
  if (
    !draft ||
    !Array.isArray(draft.sizes) ||
    !draft.sizes.length ||
    new Set(draft.sizes).size !== draft.sizes.length ||
    draft.sizes.some((id) => !Object.hasOwn(TEMPLATES, id)) ||
    !Number.isInteger(draft.quantity) ||
    draft.quantity < 1 ||
    draft.quantity > 9999 ||
    draft.numbered ||
    draft.smart
  )
    fail();
  return {
    sizes: [...draft.sizes],
    quantity: draft.quantity,
    options: cleanDesignOptions(draft.options),
    numbered: false,
    smart: false,
  };
}

/** The appearance of a reusable design, cleaned: only known values, and never an item's own web address. */
export function cleanDesignOptions(opts = {}) {
  const raw = opts || {};
  const options = {
    theme: oneOf(raw.theme, ["light", "dark", "warning"], "light"),
    codeType: oneOf(raw.codeType, ["qr", "barcode", "none"], "qr"),
    logoPlacement: oneOf(raw.logoPlacement, ["auto", "left", "header", "hidden"], "left"),
    fontScale: oneOf(raw.fontScale, ["auto", "compact", "standard", "large"], "standard"),
  };
  if (raw.qrConfig && options.codeType === "qr") {
    const qr = normalizeQrDesignConfig(raw.qrConfig);
    // URL destinations are maintained on the Library equipment record, never transferred in reusable designs.
    options.qrConfig = {
      ...qr,
      mode: qr.mode === "sku-only" ? "sku-only" : "dual-purpose",
      customUrl: "",
    };
  }
  if (raw.editableArtwork != null) {
    try {
      options.editableArtwork = snapshotArtwork(raw.editableArtwork);
    } catch {
      fail();
    }
  }
  if (raw.editableArtworkBySize != null) {
    if (typeof raw.editableArtworkBySize !== "object" || Array.isArray(raw.editableArtworkBySize)) fail();
    const bySize = {};
    for (const [templateId, elements] of Object.entries(raw.editableArtworkBySize)) {
      if (!artworkTemplateSupported(templateId)) fail();
      try {
        bySize[templateId] = snapshotArtwork(elements);
      } catch {
        fail();
      }
    }
    if (Object.keys(bySize).length > 0) options.editableArtworkBySize = bySize;
  }
  return options;
}

export function validateProductDesignStore(raw) {
  if (raw == null) return { version: VERSION, rows: [] };
  if (
    raw.version !== VERSION ||
    !Array.isArray(raw.rows) ||
    raw.rows.length > MAX_ROWS ||
    new TextEncoder().encode(JSON.stringify(raw)).length > MAX_BYTES
  )
    fail();
  const keys = new Set();
  const rows = raw.rows.map((row) => {
    if (!row || !validIdentity(row.key) || !validIdentity(row.sku) || keys.has(row.key)) fail();
    keys.add(row.key);
    return { key: row.key, sku: row.sku, draft: cleanDraft(row.draft) };
  });
  return { version: VERSION, rows };
}

export function readProductDesigns(raw, items) {
  const store = validateProductDesignStore(raw);
  const live = new Map(items.map((item) => [String(batchKey(item)), item]));
  return new Map(
    store.rows.flatMap((row) => {
      const item = live.get(row.key);
      return item && item.sku === row.sku && !item.manual ? [[batchKey(item), row.draft]] : [];
    })
  );
}

/** The store's cleaned form of a design draft, or null when the store would refuse it. */
export function storableDesign(draft) {
  try {
    return cleanDraft(draft);
  } catch {
    return null;
  }
}

// Object keys sorted at every level, so two designs that hold the same values give the same text.
function sortedForm(value) {
  if (Array.isArray(value)) return value.map(sortedForm);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortedForm(value[key])])
    );
  }
  return value;
}

/** A stable text form of a design (its sizes, copies and options), for telling whether two designs are the same. */
export function designSignature(design) {
  return JSON.stringify(sortedForm({ sizes: design.sizes, quantity: design.quantity, options: design.options }));
}

/**
 * The drafts with one product's design set to `draft`, and no other product touched. The same Map comes back when
 * that product already holds an equal design, so an unchanged design is never written again.
 */
export function withProductDesign(drafts, key, draft) {
  const held = drafts.get(key);
  if (held && designSignature(held) === designSignature(draft)) return drafts;
  const next = new Map(drafts);
  next.set(key, draft);
  return next;
}

export function serializeProductDesigns(drafts, items) {
  const rows = [];
  for (const item of items) {
    const draft = drafts.get(batchKey(item));
    if (!draft || draft.numbered || draft.smart || item.manual) continue;
    rows.push({ key: String(batchKey(item)), sku: item.sku, draft: cleanDraft(draft) });
  }
  return validateProductDesignStore({ version: VERSION, rows });
}

/** Preserve the local design on duplicate equipment keys when merging backups. */
export function mergeProductDesignStores(local, incoming) {
  const current = validateProductDesignStore(local);
  const backup = validateProductDesignStore(incoming);
  const rows = new Map(current.rows.map((row) => [row.key, row]));
  for (const row of backup.rows) {
    if (!rows.has(row.key)) rows.set(row.key, row);
  }
  return validateProductDesignStore({ version: VERSION, rows: [...rows.values()] });
}
