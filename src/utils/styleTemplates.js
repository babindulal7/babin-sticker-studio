// ST-C10: saved label styles with versions. A style is a reusable design (the sizes and the look of a
// label: colour, code type, logo place and text size), saved under a name, like a BarTender or NiceLabel
// document. It never holds an item's identity: no SKU, no name, no numbering and no item web address.
//
// - Every save adds a new version. A saved version is never changed afterwards.
// - A version starts as a draft. Publishing it makes it the style's current version: the one the
//   Designer uses when the style is chosen. Publishing a later version moves the pointer; earlier
//   published versions stay in the list, as they were.
// - A style can be archived (hidden from the Designer's list, kept with all its versions) and restored.
// - Duplicate starts a new style from any version, as a draft.
// - Labels queued with a style carry its id and version (styleRef). The job's manifest lists them and the
//   job history keeps the queue as it was, so an old job keeps the version it printed with after the
//   style changes.
// - ST-C07: a style can be a favourite, and one style can be the default. Both are this computer's own
//   choices: they change no version, and a restored backup never changes them for styles already here.
//   findStyles() searches and sorts the list for the Designer's style finder.
// Everything is local to this computer. There are no user accounts, so nothing here says who published.
import { TEMPLATES } from "../config/tokens.js";
import { cleanDesignOptions } from "./productDesignStore.js";
import { normalizeQrDesignConfig } from "./qrIdentity.js";
import { randomUuid } from "./randomId.js";

export const STYLE_TEMPLATES_SCHEMA = "babin.style-templates.v1";
export const MAX_STYLES = 100;
export const MAX_STYLE_VERSIONS = 50;
export const MAX_STYLE_BYTES = 1000000;

const fail = (message = "Invalid or unsupported saved label styles.") => {
  throw Error(message);
};
const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nameOk = (v) =>
  typeof v === "string" && v === v.trim() && v.length >= 1 && v.length <= 60 && !/[\x00-\x1f\x7f]/.test(v);
const idOk = (v) => typeof v === "string" && /^style-[A-Za-z0-9-]{1,64}$/.test(v);
const timeOk = (v) => typeof v === "string" && Number.isFinite(Date.parse(v));
const iso = (v) => new Date(v).toISOString();

/** A design as a style keeps it: approved sizes (no repeats) and a cleaned look. Throws when it is not valid. */
export function cleanStyleDesign(design) {
  if (
    !plain(design) ||
    !Array.isArray(design.sizes) ||
    !design.sizes.length ||
    design.sizes.length > 20 ||
    new Set(design.sizes).size !== design.sizes.length ||
    design.sizes.some((id) => typeof id !== "string" || !Object.hasOwn(TEMPLATES, id))
  )
    fail("A style needs one or more approved label sizes.");
  const options = cleanDesignOptions(design.options);
  return { sizes: [...design.sizes], options };
}

function cleanVersion(v, index) {
  if (
    !plain(v) ||
    v.version !== index + 1 ||
    !timeOk(v.savedAt) ||
    (v.publishedAt != null && (!timeOk(v.publishedAt) || Date.parse(v.publishedAt) < Date.parse(v.savedAt)))
  )
    fail();
  return {
    version: v.version,
    savedAt: iso(v.savedAt),
    publishedAt: v.publishedAt == null ? null : iso(v.publishedAt),
    design: cleanStyleDesign(v.design),
  };
}

function cleanStyle(s) {
  if (
    !plain(s) ||
    !idOk(s.id) ||
    !nameOk(s.name) ||
    !Array.isArray(s.versions) ||
    !s.versions.length ||
    s.versions.length > MAX_STYLE_VERSIONS ||
    (s.archivedAt != null && !timeOk(s.archivedAt)) ||
    (s.favorite != null && typeof s.favorite !== "boolean")
  )
    fail();
  const versions = s.versions.map(cleanVersion);
  const current = s.current ?? null;
  if (current !== null) {
    const pointed = versions.find((v) => v.version === current);
    if (!pointed || !pointed.publishedAt) fail();
  }
  return {
    id: s.id,
    name: s.name,
    current,
    archivedAt: s.archivedAt == null ? null : iso(s.archivedAt),
    favorite: s.favorite === true,
    versions,
  };
}

/** Reads a saved style library. Nothing saved gives an empty one. Throws on anything damaged or unknown. */
export function readStyleLibrary(raw) {
  if (raw == null) return { schema: STYLE_TEMPLATES_SCHEMA, styles: [], defaultStyleId: null };
  if (
    !plain(raw) ||
    raw.schema !== STYLE_TEMPLATES_SCHEMA ||
    !Array.isArray(raw.styles) ||
    raw.styles.length > MAX_STYLES ||
    new TextEncoder().encode(JSON.stringify(raw)).length > MAX_STYLE_BYTES
  )
    fail();
  const ids = new Set();
  const names = new Set();
  const styles = raw.styles.map((s) => {
    const style = cleanStyle(s);
    if (ids.has(style.id) || names.has(style.name.toLowerCase())) fail();
    ids.add(style.id);
    names.add(style.name.toLowerCase());
    return style;
  });
  // The default must be a style in use: saved here, not archived, with a published version.
  const defaultStyleId = raw.defaultStyleId ?? null;
  if (defaultStyleId !== null) {
    const pointed = styles.find((s) => s.id === defaultStyleId);
    if (!pointed || pointed.archivedAt || pointed.current == null) fail();
  }
  return { schema: STYLE_TEMPLATES_SCHEMA, styles, defaultStyleId };
}

const replaceStyle = (lib, style) => ({
  schema: STYLE_TEMPLATES_SCHEMA,
  styles: lib.styles.some((s) => s.id === style.id)
    ? lib.styles.map((s) => (s.id === style.id ? style : s))
    : [...lib.styles, style],
  defaultStyleId: lib.defaultStyleId ?? null,
});

function styleOf(lib, id) {
  const style = lib.styles.find((s) => s.id === id);
  if (!style) fail("That style is no longer saved. Reload the list.");
  return style;
}

/** A new id for a style. */
export function newStyleId(random = randomUuid) {
  return `style-${random()}`;
}

/** Starts a new style, with the design as its first draft version. */
export function createStyle(raw, { id, name, design, now = new Date() }) {
  const lib = readStyleLibrary(raw);
  if (!idOk(id) || lib.styles.some((s) => s.id === id)) fail("That style id is taken.");
  if (!nameOk(name)) fail("Give the style a name of up to 60 characters.");
  if (lib.styles.some((s) => s.name.toLowerCase() === name.toLowerCase()))
    fail("A style with that name already exists.");
  if (lib.styles.length >= MAX_STYLES) fail(`At most ${MAX_STYLES} styles can be saved.`);
  const style = {
    id,
    name,
    current: null,
    archivedAt: null,
    favorite: false,
    versions: [{ version: 1, savedAt: now.toISOString(), publishedAt: null, design: cleanStyleDesign(design) }],
  };
  return readStyleLibrary(replaceStyle(lib, style));
}

/**
 * Saves the design as the style's next version, a draft. expectedVersion is the number of versions the
 * caller last saw, so two windows cannot save over each other.
 */
export function saveStyleDraft(raw, { id, design, expectedVersion, now = new Date() }) {
  const lib = readStyleLibrary(raw);
  const style = styleOf(lib, id);
  if (style.archivedAt) fail("Restore the style before saving a new version.");
  if (style.versions.length !== expectedVersion) fail("The style changed. Reload the list before saving.");
  if (style.versions.length >= MAX_STYLE_VERSIONS)
    fail(`A style keeps at most ${MAX_STYLE_VERSIONS} versions. Duplicate it to carry on.`);
  const version = {
    version: style.versions.length + 1,
    savedAt: now.toISOString(),
    publishedAt: null,
    design: cleanStyleDesign(design),
  };
  return readStyleLibrary(replaceStyle(lib, { ...style, versions: [...style.versions, version] }));
}

/** Publishes a draft version and makes it the style's current version. A published version stays published. */
export function publishStyleVersion(raw, { id, version, now = new Date() }) {
  const lib = readStyleLibrary(raw);
  const style = styleOf(lib, id);
  if (style.archivedAt) fail("Restore the style before publishing.");
  const target = style.versions.find((v) => v.version === version);
  if (!target) fail("That version is not saved.");
  if (target.publishedAt) {
    // Making an earlier published version current again changes only the pointer.
    return readStyleLibrary(replaceStyle(lib, { ...style, current: version }));
  }
  const publishedAt = new Date(Math.max(now.getTime(), Date.parse(target.savedAt))).toISOString();
  const versions = style.versions.map((v) => (v.version === version ? { ...v, publishedAt } : v));
  return readStyleLibrary(replaceStyle(lib, { ...style, current: version, versions }));
}

/** Archives a style: it leaves the Designer's list and keeps all its versions. */
export function archiveStyle(raw, { id, now = new Date() }) {
  const lib = readStyleLibrary(raw);
  const style = styleOf(lib, id);
  if (style.archivedAt) return lib;
  const next = replaceStyle(lib, { ...style, archivedAt: now.toISOString() });
  // An archived style cannot stay the default.
  if (next.defaultStyleId === id) next.defaultStyleId = null;
  return readStyleLibrary(next);
}

/** Brings an archived style back. */
export function restoreStyle(raw, { id }) {
  const lib = readStyleLibrary(raw);
  const style = styleOf(lib, id);
  return readStyleLibrary(replaceStyle(lib, { ...style, archivedAt: null }));
}

/** Starts a new style from one version of another, as a draft. */
export function duplicateStyle(raw, { id, version, newId, name, now = new Date() }) {
  const lib = readStyleLibrary(raw);
  const source = styleOf(lib, id).versions.find((v) => v.version === version);
  if (!source) fail("That version is not saved.");
  return createStyle(lib, { id: newId, name, design: source.design, now });
}

/** Marks a style as a favourite, or takes the mark off. Favourites come first in the style finder. */
export function setStyleFavorite(raw, { id, favorite }) {
  const lib = readStyleLibrary(raw);
  const style = styleOf(lib, id);
  return readStyleLibrary(replaceStyle(lib, { ...style, favorite: favorite === true }));
}

/**
 * Makes a style the default: the one the style finder has chosen when the Designer opens. It only chooses
 * the style in the list; nothing is applied to a label until "Use this version" is pressed. null clears it.
 */
export function setDefaultStyle(raw, { id }) {
  const lib = readStyleLibrary(raw);
  if (id == null) return readStyleLibrary({ ...lib, defaultStyleId: null });
  const style = styleOf(lib, id);
  if (style.archivedAt) fail("Restore the style before making it the default.");
  if (style.current == null) fail("Publish a version before making the style the default.");
  return readStyleLibrary({ ...lib, defaultStyleId: id });
}

/** When the style last changed: its newest save or publish. */
export function styleUpdatedAt(style) {
  let latest = null;
  for (const v of style?.versions ?? []) {
    for (const t of [v.savedAt, v.publishedAt]) if (t && (!latest || t > latest)) latest = t;
  }
  return latest;
}

const COLOUR_WORDS = { light: "white", dark: "black", warning: "yellow" };
const CODE_WORDS = { qr: "qr code", barcode: "barcode", none: "no code" };

/** The words a style can be found by: its name, sizes, colour and code, from its current or latest version. */
export function styleSearchText(style) {
  const v = currentStyleVersion(style) ?? latestStyleVersion(style);
  const o = v?.design.options ?? {};
  const sizes = (v?.design.sizes ?? []).map((id) => {
    const t = TEMPLATES[id];
    return t ? `${t.w}x${t.h} ${t.size ?? ""} ${t.shape ?? ""} ${t.name ?? ""}` : id;
  });
  return [style.name, ...sizes, COLOUR_WORDS[o.theme] ?? "", CODE_WORDS[o.codeType] ?? ""].join(" ").toLowerCase();
}

/**
 * The style finder's list. Every word of the query must match the name, a size (such as 50x25), the colour
 * or the code. Archived styles come only when asked for. Order: the default, then favourites, then the most
 * recently changed, then by name.
 */
export function findStyles(raw, { query = "", includeArchived = false } = {}) {
  const lib = readStyleLibrary(raw);
  const words = String(query).toLowerCase().replace(/×/g, "x").split(/\s+/).filter(Boolean);
  const rank = (s) => (s.id === lib.defaultStyleId ? 0 : s.favorite ? 1 : 2);
  return lib.styles
    .filter((s) => includeArchived || !s.archivedAt)
    .filter((s) => {
      const text = styleSearchText(s).replace(/×/g, "x");
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => {
      if (Boolean(a.archivedAt) !== Boolean(b.archivedAt)) return a.archivedAt ? 1 : -1;
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      const ta = styleUpdatedAt(a) ?? "";
      const tb = styleUpdatedAt(b) ?? "";
      if (ta !== tb) return ta < tb ? 1 : -1;
      return a.name.localeCompare(b.name);
    });
}

/** The version a style uses now (its published current version), or null when nothing is published yet. */
export function currentStyleVersion(style) {
  if (!style || style.current == null) return null;
  return style.versions.find((v) => v.version === style.current) ?? null;
}

/** The latest version, published or not. */
export function latestStyleVersion(style) {
  return style?.versions?.[style.versions.length - 1] ?? null;
}

/** Styles the Designer offers: not archived, with a published version. */
export function usableStyles(raw) {
  return readStyleLibrary(raw).styles.filter((s) => !s.archivedAt && currentStyleVersion(s));
}

/** What a queued label carries to say which style version made it. */
export function styleRefOf(style, version) {
  return { id: style.id, version: version.version, name: style.name };
}

/** True when a queue entry's ref names a saved style version. */
export function validStyleRef(ref) {
  return (
    plain(ref) &&
    idOk(ref.id) &&
    Number.isInteger(ref.version) &&
    ref.version >= 1 &&
    ref.version <= MAX_STYLE_VERSIONS &&
    nameOk(ref.name)
  );
}

/**
 * True when the Designer's current sizes and look are exactly the style version's design. A label keeps the
 * style ref only then: once anything is changed by hand, the label no longer says it came from the style.
 */
export function designMatchesStyle(design, version) {
  if (!version) return false;
  try {
    // Cleaning turns an item web address mode into the product-link mode, so check the raw mode first.
    const qr = design?.options?.codeType === "qr" && design.options.qrConfig;
    if (qr) {
      const raw = normalizeQrDesignConfig(qr);
      if (raw.customUrl || raw.mode !== (version.design.options.qrConfig?.mode ?? raw.mode)) return false;
    }
    const a = cleanStyleDesign(design);
    const b = version.design;
    return JSON.stringify(a.sizes) === JSON.stringify(b.sizes) && sameOptions(a.options, b.options);
  } catch {
    return false;
  }
}

function sameOptions(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (JSON.stringify(sortKeys(a[k])) !== JSON.stringify(sortKeys(b[k]))) return false;
  }
  return true;
}

function sortKeys(v) {
  if (!plain(v)) return v;
  return Object.fromEntries(
    Object.keys(v)
      .sort()
      .map((k) => [k, sortKeys(v[k])])
  );
}

/**
 * Joins a backup's styles with this computer's. A style only one side has is added. Where both have it, the
 * versions must agree as far as both go; the longer history is kept, a version published on either side stays
 * published,
 * and this computer's current version, archive state and favourite mark stay. A style only the backup has keeps
 * its favourite mark. The backup's default is used only when this computer has none and that style is usable.
 * A disagreement changes nothing and throws.
 */
export function mergeStyleLibraries(local, incoming) {
  const a = readStyleLibrary(local);
  const b = readStyleLibrary(incoming);
  const merged = [...a.styles];
  for (const theirs of b.styles) {
    const index = merged.findIndex((s) => s.id === theirs.id);
    if (index < 0) {
      if (merged.some((s) => s.name.toLowerCase() === theirs.name.toLowerCase()))
        fail(`Two different styles are both called "${theirs.name}". Rename one before restoring.`);
      merged.push(theirs);
      continue;
    }
    const ours = merged[index];
    const shared = Math.min(ours.versions.length, theirs.versions.length);
    for (let i = 0; i < shared; i++) {
      const x = ours.versions[i];
      const y = theirs.versions[i];
      if (x.savedAt !== y.savedAt || JSON.stringify(x.design) !== JSON.stringify(y.design))
        fail(`The style "${ours.name}" has different versions in the backup. Nothing was changed.`);
    }
    const longer = theirs.versions.length > ours.versions.length ? theirs.versions : ours.versions;
    const versions = longer.map((v, i) => {
      const other = (longer === ours.versions ? theirs.versions : ours.versions)[i];
      const times = [v.publishedAt, other?.publishedAt].filter(Boolean).sort();
      return { ...v, publishedAt: times[0] ?? null };
    });
    merged[index] = { ...ours, versions, current: ours.current ?? theirs.current };
  }
  if (merged.length > MAX_STYLES) fail(`At most ${MAX_STYLES} styles can be saved.`);
  let defaultStyleId = a.defaultStyleId;
  if (!defaultStyleId && b.defaultStyleId) {
    const theirs = merged.find((s) => s.id === b.defaultStyleId);
    if (theirs && !theirs.archivedAt && theirs.current != null) defaultStyleId = theirs.id;
  }
  return readStyleLibrary({ schema: STYLE_TEMPLATES_SCHEMA, styles: merged, defaultStyleId });
}
