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
  const opts = draft.options || {};
  const options = {
    theme: oneOf(opts.theme, ["light", "dark", "warning"], "light"),
    codeType: oneOf(opts.codeType, ["qr", "barcode", "none"], "qr"),
    logoPlacement: oneOf(opts.logoPlacement, ["auto", "left", "header", "hidden"], "left"),
    fontScale: oneOf(opts.fontScale, ["auto", "compact", "standard", "large"], "standard"),
  };
  if (opts.qrConfig && options.codeType === "qr") {
    const qr = normalizeQrDesignConfig(opts.qrConfig);
    // URL destinations are maintained on the Library equipment record, never transferred in reusable designs.
    options.qrConfig = {
      ...qr,
      mode: qr.mode === "sku-only" ? "sku-only" : "dual-purpose",
      customUrl: "",
    };
  }
  if (opts.editableArtwork != null) {
    try {
      options.editableArtwork = snapshotArtwork(opts.editableArtwork);
    } catch {
      fail();
    }
  }
  if (opts.editableArtworkBySize != null) {
    if (typeof opts.editableArtworkBySize !== "object" || Array.isArray(opts.editableArtworkBySize)) fail();
    const bySize = {};
    for (const [templateId, elements] of Object.entries(opts.editableArtworkBySize)) {
      if (!artworkTemplateSupported(templateId)) fail();
      try {
        bySize[templateId] = snapshotArtwork(elements);
      } catch {
        fail();
      }
    }
    if (Object.keys(bySize).length > 0) options.editableArtworkBySize = bySize;
  }
  return { sizes: [...draft.sizes], quantity: draft.quantity, options, numbered: false, smart: false };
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
