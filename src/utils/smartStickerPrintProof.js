import { packSheets } from "./sheetPacking.js";
import { qrModuleCount } from "./codeGeometry.js";
import { artworkTextFit } from "./layoutArtwork.js";
import { minQrModuleMm } from "./jobPlanner.js";
import { brandingNumberAt, smartStickerLayout } from "./smartStickerLayout.js";
import { applySmartOverrides } from "./smartStickerEdits.js";

export const smartProofInset = (h) => (h <= 15 ? 1 : h <= 30 ? 2.5 : 4);
const sizes = { A4: [210, 297], A3: [297, 420], Letter: [215.9, 279.4] };

// Only synthetic drafts enter this preflight. Recompute all geometry and fit from the draft,
// never from an untrusted caller's placement list. No production queue or print authorization.
export function smartProofArtwork(settings, overrides = {}, { paper = "A4", rollDpi = null } = {}) {
  const w = Number(settings.width);
  const h = settings.shape === "circle" ? w : Number(settings.height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 10 || h < 8 || w > 120 || h > 100) {
    throw Error("Proof dimensions must be 10–120 mm wide and 8–100 mm high.");
  }
  const inset = smartProofInset(h);
  const maxR = Math.min(2, w / 2, h / 2);
  const rawRadius =
    settings.shape === "rounded"
      ? settings.radius === undefined || settings.radius === null || settings.radius === ""
        ? maxR
        : Number(settings.radius)
      : 0;
  if (settings.shape === "rounded" && (!Number.isFinite(rawRadius) || rawRadius <= 0 || rawRadius > maxR)) {
    throw Error("Rounded corner radius must be above 0 up to " + maxR + " mm.");
  }
  const fontMm =
    settings.fontMm === undefined || settings.fontMm === null || settings.fontMm === "" ? 5 : Number(settings.fontMm);
  if (!Number.isFinite(fontMm) || fontMm < 2 || fontMm > 12) {
    throw Error("Font size must be 2–12 mm.");
  }
  const auto = smartStickerLayout({
    ...settings,
    w,
    h,
    inset,
    radius: rawRadius,
  });
  const plan = applySmartOverrides(auto, overrides, inset);
  const minimum = minQrModuleMm({ roll: paper === "Roll", dpi: rollDpi });
  const errors = [];
  const layers = plan.layers.map((layer) => {
    if (layer.id === "qr") {
      const modules = qrModuleCount(layer.value, "M");
      const moduleMm = modules ? layer.w / (modules + 8) : 0;
      if (moduleMm < minimum - 1e-7) errors.push("QR is too dense for the selected media.");
      return { ...layer, moduleMm };
    }
    if (layer.id === "logo") return layer;
    const fit = artworkTextFit({ ...layer, id: "caption", text: layer.value, fontMm }, null);
    if (!fit.fits) errors.push(layer.id + " does not fit at the minimum readable size.");
    return { ...layer, fit };
  });
  return { ...plan, layers, errors };
}

export function planSmartProofBatch(
  drafts,
  { paper = "A4", orientation = "portrait", rollDpi = null, rollWidth = 80, gap = 1.5, margin = 5 } = {}
) {
  if (!Array.isArray(drafts) || !drafts.length || drafts.length > 40) throw Error("Add 1–40 draft designs.");
  if (!["A4", "A3", "Letter", "Roll"].includes(paper) || !["portrait", "landscape"].includes(orientation)) {
    throw Error("Unsupported paper or orientation.");
  }
  if (!Number.isFinite(gap) || gap < 0 || gap > 10 || !Number.isFinite(margin) || margin < 0 || margin > 20) {
    throw Error("Invalid paper spacing.");
  }
  if (paper === "Roll" && (!Number.isFinite(rollWidth) || rollWidth < 20 || rollWidth > 120)) {
    throw Error("Roll width must be 20–120 mm.");
  }
  const errors = [];
  const labels = [];
  drafts.forEach((draft, index) => {
    if (!Number.isInteger(draft.qty) || draft.qty < 1 || draft.qty > 50 || labels.length + draft.qty > 200) {
      throw Error("Proof batch supports at most 200 labels, 50 copies per design.");
    }
    for (let copy = 0; copy < draft.qty; copy++) {
      const settings = draft.settings;
      const numbered =
        settings.mode === "branding" && settings.sequence
          ? { ...settings, number: brandingNumberAt(settings.number, copy) }
          : settings;
      const art = smartProofArtwork(numbered, draft.overrides, { paper, rollDpi });
      errors.push(...art.errors.map((error) => "Design " + (index + 1) + ", copy " + (copy + 1) + ": " + error));
      labels.push({ id: index + 1 + "-" + (copy + 1), w: art.w, h: art.h, shape: art.shape, art });
    }
  });
  let pages;
  if (paper === "Roll") {
    // Conservative single-lane continuous roll estimate. No die-cut or cutter approval.
    pages = labels
      .filter((label) => {
        if (label.w <= rollWidth) return true;
        errors.push("Label " + label.id + " is wider than the selected roll.");
        return false;
      })
      .map((label) => ({
        widthMm: rollWidth,
        heightMm: label.h,
        items: [{ item: label, x: (rollWidth - label.w) / 2, y: 0, w: label.w, h: label.h, rotated: false }],
      }));
  } else {
    const [w, h] = sizes[paper];
    const [pageW, pageH] = orientation === "landscape" ? [h, w] : [w, h];
    const packed = packSheets(labels, { pageW, pageH, margin, gap, allowRotate: false });
    errors.push(...packed.unplaced.map((label) => "Label " + label.id + " cannot fit on this sheet."));
    pages = packed.pages.map((page) => ({ ...page, widthMm: pageW, heightMm: pageH }));
  }
  const placed = pages.reduce((total, page) => total + page.items.length, 0);
  return {
    previewOnly: true,
    ok: !errors.length && placed === labels.length,
    paper,
    requested: labels.length,
    placed,
    pages,
    errors,
    rollLengthMm:
      paper === "Roll"
        ? pages.reduce((sum, page) => sum + page.heightMm, 0) + Math.max(0, pages.length - 1) * gap
        : null,
  };
}
