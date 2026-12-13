// Pure JavaScript tokens, constants, and geometry helpers
import { fitsInLines } from "./fonts.js";
import { parseCustomTemplate } from "../utils/customTemplate.js";

// Values are CSS variables so the app can switch light/dark (see theme.js).
export const C = {
  bg: "var(--bg)",
  bgSubtle: "var(--bg-subtle)",
  card: "var(--card)",
  border: "var(--border)",
  borderHover: "var(--border-hover)",
  white: "var(--text)",
  muted: "var(--muted)",
  red: "var(--red)",
  redDim: "var(--red-dim)",
  accent: "var(--accent)",
  orange: "var(--orange)",
  yellow: "var(--yellow)",
  gray: "var(--gray)",
  green: "var(--green)",
  cyan: "var(--cyan)",
  blue: "var(--blue)",
  purple: "var(--purple)",
  // Skin names (DESIGN_PLAN B7). New code uses these; the legacy keys above stay for the views that have not migrated.
  canvas: "var(--canvas)",
  previewBg: "var(--preview-bg)",
  surface: "var(--surface)",
  surface2: "var(--surface-2)",
  surface3: "var(--surface-3)",
  control: "var(--control)",
  control2: "var(--control2)",
  text: "var(--text)",
  text2: "var(--text-2)",
  disabled: "var(--disabled)",
  inputLine: "var(--input-line)",
  btnBg: "var(--btn-bg)",
  btnText: "var(--btn-text)",
  link: "var(--link)",
  navActive: "var(--nav-active)",
  wash: "var(--wash)",
  onAccent: "var(--on-accent)",
  redFg: "var(--st-red-fg)",
  greenFg: "var(--st-green-fg)",
  blueFg: "var(--st-blue-fg)",
  amberFg: "var(--st-amber-fg)",
  orangeFg: "var(--st-orange-fg)",
  tintGreen: "var(--tint-green)",
  tintBlue: "var(--tint-blue)",
  tintRed: "var(--tint-red)",
  tintAmber: "var(--tint-amber)",
  tintGray: "var(--tint-gray)",
};

export const CAT_TEMPLATE = {
  Camera: "t3",
  Lens: "t2x",
  Lighting: "t3",
  Light: "t3",
  Grip: "t4",
  Tripod: "t4",
  Audio: "t2",
  Wireless: "t3",
  "Wireless Video": "t3",
  "Battery / Power": "t2",
  Battery: "t2",
  "V-Mount Battery": "t2",
  Monitor: "t3",
  Accessories: "t1",
  Cable: "tc",
  "Cables & Connectivity": "tc",
  Cables: "tc",
  Adapter: "t1",
  Case: "t4",
  Gimbal: "t3",
};

export const CATEGORIES = [
  "All",
  "Camera",
  "Lens",
  "Lighting",
  "Grip",
  "Audio",
  "Wireless",
  "Battery / Power",
  "Monitor",
  "Accessories",
  "Other",
];

export const TYPE_COLORS = {
  Camera: C.red,
  Lens: C.orange,
  Lighting: C.yellow,
  Grip: C.gray,
  Audio: C.green,
  Wireless: C.cyan,
  "Battery / Power": C.blue,
  Monitor: C.purple,
  Accessories: C.white,
  Other: C.white,
};

export const TEMPLATES = {
  t1: {
    id: "t1",
    name: "Micro Tag",
    size: "32 x 10 mm",
    w: 32,
    h: 10,
    bleed: 1,
    safe: 1,
    desc: "Lens caps, hotshoes, small mounts",
  },
  t1l: {
    id: "t1l",
    name: "Mini Equipment",
    size: "45 x 15 mm",
    w: 45,
    h: 15,
    bleed: 1.2,
    safe: 1.4,
    desc: "Lav mics, wireless TX/RX, batteries",
  },
  t2: {
    id: "t2",
    name: "Compact Tag",
    size: "38 x 19 mm",
    w: 38,
    h: 19,
    bleed: 1.2,
    safe: 1.5,
    desc: "Lenses, monitors, compact LED lights",
  },
  t2x: {
    id: "t2x",
    name: "Equipment Tag",
    size: "51 x 25 mm",
    w: 51,
    h: 25,
    bleed: 1.4,
    safe: 2,
    desc: "Lenses, lights, monitors",
  },
  t2l: {
    id: "t2l",
    name: "Medium Square",
    size: "45 x 25 mm",
    w: 45,
    h: 25,
    bleed: 1.4,
    safe: 1.8,
    desc: "Standard 45x25 roll & sheet label",
  },
  t2m: {
    id: "t2m",
    name: "Standard Roll",
    size: "62 x 29 mm",
    w: 62,
    h: 29,
    bleed: 1.5,
    safe: 2,
    desc: "Brother DK-11209 & Dymo standard roll",
  },
  t3: {
    id: "t3",
    name: "Studio Flagship",
    size: "70 x 30 mm",
    w: 70,
    h: 30,
    bleed: 2,
    safe: 2.5,
    desc: "Cinema cameras, heavy gimbals, pro heads",
  },
  t4: {
    id: "t4",
    name: "Flight Case / Gear",
    size: "100 x 45 mm",
    w: 100,
    h: 45,
    bleed: 3,
    safe: 4,
    desc: "Pelican cases, road trunks, big light kits",
  },
  tc: {
    id: "tc",
    name: "Cable Wrap Flag",
    size: "98 x 15 mm",
    w: 98,
    h: 15,
    bleed: 1.2,
    safe: 1.6,
    desc: "Dual-sided flag for HDMI, SDI, XLR, Power",
  },
  tp: {
    id: "tp",
    name: "Hidden Property Tag",
    size: "32 x 10 mm",
    w: 32,
    h: 10,
    bleed: 1,
    safe: 1,
    desc: "Second label out of sight: battery doors, under plates, inside cases",
  },
  tq: {
    id: "tq",
    name: "Prep Check Tag",
    size: "51 x 25 mm",
    w: 51,
    h: 25,
    bleed: 1.4,
    safe: 2,
    desc: "Signed and dated when gear passes prep",
  },
  // Shapes. A square is an ordinary rectangle with equal sides; a circle or oval has `shape` set and its
  // label is drawn round (StickerRender) with the code inside the curve (roundCodeMm).
  tsq: {
    id: "tsq",
    studioOnly: true,
    name: "Square 40 mm",
    size: "40 x 40 mm",
    w: 40,
    h: 40,
    bleed: 1.5,
    safe: 2,
    desc: "Square tags for cases, drawers and small parts",
  },
  tcr: {
    id: "tcr",
    studioOnly: true,
    name: "Round 30 mm",
    size: "30 mm circle",
    w: 30,
    h: 30,
    shape: "circle",
    bleed: 1.2,
    safe: 1.8,
    desc: "Round tags for knobs, caps and lens hoods",
  },
  tov: {
    id: "tov",
    studioOnly: true,
    name: "Oval 51 x 25 mm",
    size: "51 x 25 mm oval",
    w: 51,
    h: 25,
    shape: "oval",
    bleed: 1.2,
    safe: 1.8,
    desc: "Oval tags for rig plates and small cases",
  },
};

export const TEMPLATE_IDS = ["t1", "t1l", "t2", "t2x", "t2l", "tc", "t2m", "t3", "t4", "tp", "tq", "tsq", "tcr", "tov"];

// Round and oval labels: `shape` is "circle" or "oval". Squares and rectangles have no shape field.
export function isRoundTemplate(t) {
  return t?.shape === "circle" || t?.shape === "oval";
}

// Side (mm) of the code square inside a round or oval label. It stays well inside the curve, so the corners clear it.
export function roundCodeMm(t) {
  return Math.min(t.w, t.h) * 0.56;
}

// Sizes grouped by what they go on. The first five cover most gear; the shapes and the rest sit under "More sizes".
export const SIZE_GROUPS = [
  { id: "cable", label: "Cable", templateId: "tc" },
  { id: "accessory", label: "Small accessory", templateId: "t1l" },
  { id: "lens", label: "Lens / monitor", templateId: "t2x" },
  { id: "body", label: "Camera / light", templateId: "t3" },
  { id: "case", label: "Case / big kit", templateId: "t4" },
  { id: "round", label: "Round", templateId: "tcr" },
  { id: "square", label: "Square", templateId: "tsq" },
  { id: "oval", label: "Oval", templateId: "tov" },
];
export const MORE_TEMPLATE_IDS = TEMPLATE_IDS.filter((id) => !SIZE_GROUPS.some((g) => g.templateId === id));
export const PAGES = ["import", "library", "designer", "print", "production"];

export const STORE_KEYS = {
  items: "babin_sticker_items",
  queue: "babin_sticker_queue",
  page: "babin_sticker_page",
  settings: "babin_sticker_settings",
  designerTemplate: "babin_sticker_designer_template",
  designerItemRef: "babin_sticker_designer_item_ref",
  libraryBulkTemplates: "babin_sticker_library_bulk_templates",
  libraryBatchPreference: "babin_sticker_library_batch_preference_v1",
  libraryRowTemplateChoice: "babin_sticker_library_row_choice",
  theme: "babin_sticker_theme",
  // ST-04 / ST-05: measured printer and cutter corrections
  printerCalibration: "babin_sticker_printer_calibration",
  cutterCalibration: "babin_sticker_cutter_calibration",
  // ST-09: saved stock profiles (inkjet sheet, vinyl print-and-cut sheet, thermal roll)
  mediaProfiles: "babin_sticker_media_profiles",
  // ST-11: the print and cut history of jobs (append-only events; see src/utils/jobHistory.js)
  jobHistory: "babin_job_history",
  placementGuides: "babin_placement_guides",
  layoutDrafts: "babin_layout_drafts",
  // Saved manual labels (rack, shelf, case) to print again; see src/utils/savedManualLabels.js
  manualLabels: "babin_manual_labels",
};

export const DEFAULT_SETTINGS = {
  brand: "Babin Rentals",
  phone: "9712052571",
  website: "babinrentals.com",
  propertyText: "PROPERTY OF BABIN RENTALS",
  customLogo: null,
  defaultTheme: "light", // "dark" | "light" | "warning"
  defaultCodeType: "qr", // "qr" | "barcode" | "none"
  logoPlacement: "left", // "left" | "header" | "hidden"
  codeOnSmallLabels: false, // labels 19mm tall or less
  fontScale: "standard", // "compact" | "standard" | "large"
  showPhone: true,
  showCategoryBadge: true,
  showCutMarks: false,
  paperSize: "A4",
  showIfFound: true, // "If found, please call" on Flight Case labels
  cutterBleedMm: 1, // vinyl cutter sheets: background printed past each cut line
  cutterGapMm: 2, // vinyl cutter sheets: space between labels
};

// The bare SKU, the same value as the label's barcode. Small labels print this in their QR.
export function labelQrValue(sku) {
  return String(sku ?? "").trim();
}

// RULING 2026-12-13 (Babin, replaces O-31 of 2026-12-08): on labels 25 mm tall and up, the QR holds the
// item's shop page link with the SKU in it, so a phone scan opens the page and the in-app scan check still
// reads the SKU (see normalizeScan). Smaller labels keep the bare SKU, because the longer link makes their
// QR squares too fine to scan. The barcode always holds the bare SKU.
export const QR_LINK_MIN_HEIGHT_MM = 25;

/** The shop page name for an item, as babinrentals.com writes it: "Sony FX5 Body Kit (No Lens)" -> "sony-fx5-body-kit-no-lens". */
export function productSlug(name) {
  return String(name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function shopHost(website) {
  return (
    String(website || DEFAULT_SETTINGS.website)
      .trim()
      .replace(/^https?:\/\//i, "")
      .split(/[/?#]/)[0]
      .toLowerCase() || DEFAULT_SETTINGS.website
  );
}

/**
 * The item's shop page link with its SKU added as ?sku=. A saved QR URL is used only when it is a product page on
 * the shop's own site, so a link from a spreadsheet can never send a scan somewhere else. Otherwise the link is
 * built from the item name. Empty when there is no SKU or no name to build from.
 */
export function labelShopLink(item, { website } = {}) {
  const sku = labelQrValue(item?.sku);
  // A manual label (rack, shelf, case) is not a product, so its QR holds the bare code (see manualLabels.js).
  if (!sku || item?.manual === true) return "";
  const host = shopHost(website);
  let path = "";
  try {
    const saved = new URL(String(item?.qr_url ?? "").trim());
    const savedHost = saved.hostname.toLowerCase().replace(/^www\./, "");
    if (
      /^https?:$/.test(saved.protocol) &&
      savedHost === host.replace(/^www\./, "") &&
      /^\/products\/[^/]+\/?$/.test(saved.pathname)
    )
      path = saved.pathname.replace(/\/$/, "");
  } catch {
    // Not a URL: build the link from the name.
  }
  if (!path) {
    const slug = productSlug(item?.name);
    if (!slug) return "";
    path = `/products/${slug}`;
  }
  return `https://${host}${path}?sku=${encodeURIComponent(sku)}`;
}

/** What a label's QR holds: the shop link on labels 25 mm tall and up, otherwise (or with no link) the bare SKU. */
export function labelQrContent(item, templateId, { website } = {}) {
  const sku = labelQrValue(item?.sku);
  const t = layoutTemplate(templateId);
  if (!sku || !t || t.h < QR_LINK_MIN_HEIGHT_MM) return sku;
  return labelShopLink(item, { website }) || sku;
}

// The name a label prints. The full name stays unless it would be cut off at this size and the item
// has a short name, which then takes its place.
export function labelName(item, sizeMm, widthMm, lines = 1) {
  const name = item?.name || "Equipment Item";
  const short = String(item?.shortName ?? "").trim();
  if (!short || fitsInLines(name, sizeMm, widthMm, lines)) return name;
  return short;
}

// Sticker background colours, in the order the designer shows them.
export const STICKER_COLOURS = [
  { id: "light", label: "White", swatch: "#FFFFFF" },
  { id: "dark", label: "Black", swatch: "#000000" },
  { id: "warning", label: "Yellow", swatch: "#F5C542" },
];

// White margin (mm) kept around a QR or barcode. On a white sticker the label itself is the margin.
// On black or yellow, scanners need a white panel around the code to find its edges.
export function codeQuietZoneMm(theme, labelHeightMm) {
  if (theme === "light" || !theme) return 0;
  return labelHeightMm <= 15 ? 0.8 : 1.2;
}

// Inner padding of a label, by height: the general layouts (not the micro, cable or tag layouts).
export function labelPadMm(t, hasContents = false) {
  return t.h <= 19 ? 1.5 : t.h <= 30 ? 2.5 : hasContents ? 3 : 4;
}

// Outside size (mm) of a label's QR box, as StickerRender draws it. 0 for labels that draw no QR.
export function qrOuterMm(templateId, { hasContents = false } = {}) {
  const t = layoutTemplate(templateId);
  if (TEXT_ONLY_TEMPLATES.includes(t.id)) return 0;
  if (t.id === "t1") return t.h - 0.9 * 2;
  if (t.id === "tc") return t.h - 3;
  if (isRoundTemplate(t)) return roundCodeMm(t);
  const inner = t.h - labelPadMm(t, hasContents) * 2;
  return Math.min(inner, t.w * (t.h <= 25 && t.w <= 45 ? 0.38 : 0.44));
}

// Width (mm) of the QR modules themselves: the box minus its white margin and thin frame.
export const QR_FRAME_MM = 0.3;
export function qrSizeMm(templateId, { theme = "light", hasContents = false } = {}) {
  const t = layoutTemplate(templateId);
  const outer = qrOuterMm(t.id, { hasContents });
  if (!outer) return 0;
  const framed = theme !== "dark" && t.id !== "t1";
  const inset = framed ? codeQuietZoneMm("warning", t.h) + QR_FRAME_MM : codeQuietZoneMm(theme, t.h);
  return Math.max(0, outer - inset * 2);
}

// A full black fill on a direct-thermal roll prints patchy and wears the print head.
export function blackOnThermal(paperSize, themes) {
  return paperSize === "Roll" && themes.some((t) => t === "dark");
}

// Labels that never carry a code: the hidden tag stays small and plain, the prep tag is for writing on.
export const TEXT_ONLY_TEMPLATES = ["tp", "tq"];

// Settings win over per-item choices: "none" turns codes off everywhere,
// and small labels stay text-only unless explicitly enabled.
export function resolveCodeType({ templateId, requested, settings }) {
  if (settings?.defaultCodeType === "none") return "none";
  const t = layoutTemplate(templateId);
  if (TEXT_ONLY_TEMPLATES.includes(t.id)) return "none";
  if (t.h <= 19 && !settings?.codeOnSmallLabels) return "none";
  const code = requested || settings?.defaultCodeType || "qr";
  return isRoundTemplate(t) && code !== "none" ? "qr" : code;
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function resolveTemplateId(templateId) {
  const legacy = { t5: "t2", t6: "t1", t7: "t4", t8: "t4", t9: "t4" };
  return TEMPLATES[templateId] ? templateId : legacy[templateId] || "t3";
}

// Layout-specific resolver: preserve a validated custom geometry ID without mutating TEMPLATES.
// Unknown legacy IDs keep their original fallback; malformed custom IDs are blocked by the planner.
export function resolveLayoutTemplateId(id) {
  return parseCustomTemplate(id)?.id || resolveTemplateId(id);
}
export function layoutTemplate(id) {
  return parseCustomTemplate(id) || TEMPLATES[resolveTemplateId(id)];
}
export function normalizeTemplateIds(ids) {
  if (!Array.isArray(ids)) return TEMPLATE_IDS;
  return ids.map(resolveTemplateId).filter((id) => TEMPLATES[id]);
}

export function getEquipmentType(category = "", name = "") {
  const raw = `${category} ${name}`.toLowerCase();
  if (/^camera$/.test(raw.trim())) return "Camera";
  if (/^lens$/.test(raw.trim())) return "Lens";
  if (/lighting/.test(raw)) return "Lighting";
  if (/grip|support|stabilization/.test(raw)) return "Grip";
  if (/audio|communication/.test(raw)) return "Audio";
  if (/monitor|wireless video/.test(raw)) return "Wireless";
  if (/power|batter/.test(raw)) return "Battery / Power";
  if (/media|storage|accessories|cables|connectivity|crew|services|production/.test(raw)) return "Accessories";
  if (/camera|komodo|fx3|a7|ronin 4d|insta360/.test(raw)) return "Camera";
  if (/lens|prime|zoom|anamorphic|macro|mount|filter|nd|polarizer/.test(raw)) return "Lens";
  if (/light|aputure|amaran|tube|rgb|spotlight|flash|lantern|softbox/.test(raw)) return "Lighting";
  if (/grip|stand|tripod|rig|dolly|jib|skimmer|frame|cart|clamp|arm|boom/.test(raw)) return "Grip";
  if (/audio|mic|microphone|rode|intercom|comset|headset/.test(raw)) return "Audio";
  if (/wireless|transmitter|receiver|tx|rx|cineview|cosmo|accsoon|hollyland/.test(raw)) return "Wireless";
  if (/battery|power|v-mount|vmount|charger|plate|np-f|npfz|d-tap|dtap|generator/.test(raw)) return "Battery / Power";
  if (/monitor|ninja|desview|portkeys|feelworld|viltrox/.test(raw)) return "Monitor";
  if (TYPE_COLORS[category]) return category;
  return "Accessories";
}

export function suggestTemplate(category, name = "") {
  const raw = `${category || ""} ${name || ""}`.toLowerCase();
  if (/cable|cables|cord|wire|lead|extension|patch|d-?tap|usb-?c|hdmi|xlr|bnc|sdi|power cable|powercon/.test(raw))
    return "tc";
  const type = getEquipmentType(category, name);
  return CAT_TEMPLATE[type] || CAT_TEMPLATE[category] || "t3";
}

export function fitTextPx(text, maxWidth, minSize, maxSize, avgCharWidth = 0.62) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return minSize;
  const widthFit = Math.floor(maxWidth / Math.max(cleaned.length * avgCharWidth, 1));
  return Math.max(minSize, Math.min(maxSize, widthFit));
}

export function fitWrappedTextPx(text, maxWidth, maxLines, minSize, maxSize, avgCharWidth = 0.58) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return minSize;
  const lineFit = Math.floor((maxWidth * maxLines) / Math.max(cleaned.length * avgCharWidth, 1));
  return Math.max(minSize, Math.min(maxSize, lineFit));
}

export function calculateFitSkuFontSize({
  sku = "",
  availableWidth = 100,
  maxFs = 11,
  minFs = 6.5,
  showIcon = false,
  compact = false,
}) {
  const raw = String(sku || "").trim();
  if (!raw) return minFs;
  // Account for pill padding (compact: 2x3=6, standard: 2x5=10), border (2px), and icon (14px)
  const pillOverhead = (compact ? 8 : 12) + (showIcon ? 14 : 0);
  const availableTextW = Math.max(availableWidth - pillOverhead, 10);
  // Monospace tabular glyphs are approx 0.60 * fontSize wide
  const fitFs = Math.floor(availableTextW / Math.max(raw.length * 0.6, 1));
  return Math.max(minFs, Math.min(maxFs, fitFs));
}

export function calculateSmartFontSizes({
  name = "",
  sku = "",
  propertyText = "",
  availableWidth = 100,
  availableHeight = 50,
  fontScale = "standard", // "compact" | "standard" | "large"
  maxNameLines = 2,
  showCategory = true,
  compactPill = false,
}) {
  const mult = fontScale === "large" ? 1.18 : fontScale === "compact" ? 0.88 : 1.0;

  // SKU font size: the primary operational identifier, bold & readable
  // Account for pill padding and category icon overhead
  const pillPadding = compactPill ? 8 : 12;
  const iconExtra = !showCategory ? 14 : 0;
  const skuNetWidth = Math.max(availableWidth - pillPadding - iconExtra, 16);

  const skuClean = String(sku || "").trim();
  const skuFitW = Math.floor(skuNetWidth / Math.max(skuClean.length * 0.6, 1));
  const skuMax = Math.round(availableHeight * 0.32 * mult);
  const skuFs = Math.max(6.5, Math.min(skuMax, Math.round(skuFitW * 0.96 * mult)));

  // Property / Brand caption font size
  const propClean = String(propertyText || "").trim();
  const propMax = Math.round(availableHeight * 0.16 * mult);
  const propFitW = Math.floor(availableWidth / Math.max(propClean.length * 0.58, 1));
  const propFs = Math.max(4.5, Math.min(propMax, Math.round(propFitW * mult)));

  // Equipment Name font size: auto-wrapping
  const nameClean = String(name || "").trim();
  const remainingH = Math.max(availableHeight - skuFs - propFs - 4, 10);
  const nameLineH = remainingH / maxNameLines;
  const nameFitW = Math.floor((availableWidth * maxNameLines) / Math.max(nameClean.length * 0.54, 1));
  const nameMax = Math.round(nameLineH * 0.92 * mult);
  const nameFs = Math.max(6.5, Math.min(nameMax, Math.round(nameFitW * mult)));

  return {
    skuFs,
    nameFs,
    propFs,
    lineClamp: maxNameLines,
  };
}

export function clampPositiveInt(value, fallback = 1) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// A unit number is a zero-padded number after a separator at the end of the SKU: CAM-FX3-01, KIT_001.
// Other trailing digits belong to the model (LNS-SIG-2470, A7S3) and are never counted up.
export function parseSkuSeed(sku) {
  const raw = String(sku || "").trim();
  const match = raw.match(/^(.*[-_.\s/])(0\d+)$/);
  if (!match) return null;
  return {
    prefix: match[1],
    start: clampPositiveInt(match[2], 1),
    pad: Math.max(1, String(match[2]).length),
  };
}

export function makeSequencedSku(baseSku, sequenceConfig, offset = 0) {
  const raw = String(baseSku || "").trim();
  if (!sequenceConfig?.enabled) return raw;
  const parsed = parseSkuSeed(raw);
  const prefix = sequenceConfig.prefix ?? parsed?.prefix ?? (raw ? `${raw}-` : "SKU-");
  const pad = Math.max(1, clampPositiveInt(sequenceConfig.pad ?? parsed?.pad ?? 2, 2));
  const defaultStart = parsed?.start ?? 1;
  const start = clampPositiveInt(sequenceConfig.start ?? defaultStart, defaultStart);
  const nextNumber = start + offset;
  return `${prefix}${String(nextNumber).padStart(pad, "0")}`;
}

// How many labels one queue action prints: one per unit owned.
export function labelCountFor(item) {
  return Math.max(1, parseInt(item?.quantity, 10) || 1);
}

// The item one numbered label stands for. A serial number belongs to one physical unit, so it is
// left off labels numbered across several units, where it would be wrong on all but one.
export function unitItem(item, sku, numbered) {
  const unit = { ...item, sku };
  if (labelCountFor(item) > 1 && Array.isArray(item?.units)) {
    delete unit.serial_number;
    // Resolve by the actual canonical unit SKU, not the position in a partial or reordered job.
    const index = item.units.findIndex(
      (_, i) => i < labelCountFor(item) && makeSequencedSku(item.sku, { enabled: true }, i) === sku
    );
    const serial = index >= 0 ? String(item.units[index]?.serial ?? "").trim() : "";
    if (serial) unit.serial_number = serial;
  } else if (numbered) delete unit.serial_number;
  return unit;
}

// Number of things in a case, from its contents list: "2x V-mount battery" counts as 2.
export function contentsCount(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .reduce((sum, line) => {
      const m = line.match(/^(\d+)\s*[x×]\s*\S/i);
      return sum + (m ? Math.max(1, parseInt(m[1], 10)) : 1);
    }, 0);
}

// Case contents for a Flight Case label: one line each, at most `max` lines.
export function parseContents(text, max = 3) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length <= max) return lines;
  return [...lines.slice(0, max - 1), `+${lines.length - (max - 1)} more`];
}
