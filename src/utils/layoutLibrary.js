// ST-18: bounded, versioned local design drafts. Never accepted by the production planner.
import { validateLayoutDraft } from "./layoutDraft.js";
export const LAYOUT_LIBRARY_SCHEMA = "babin.layout-drafts.v1";
export const MAX_LAYOUT_BYTES = 512000;
const fail = () => {
  throw Error("Invalid or unsupported layout draft library.");
};
const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nameOk = (v) =>
  typeof v === "string" && v === v.trim() && v.length >= 1 && v.length <= 80 && !/[\x00-\x1f\x7f]/.test(v);
const idOk = (v) => typeof v === "string" && /^draft-[A-Za-z0-9-]{1,64}$/.test(v);
const copyElements = (elements) =>
  elements.map(({ id, x, y, w, h, locked, text, fontMm, align }) => ({
    id,
    x,
    y,
    w,
    h,
    locked,
    ...(text !== undefined ? { text } : {}),
    ...(fontMm !== undefined ? { fontMm } : {}),
    ...(align !== undefined ? { align } : {}),
  }));
function cleanVersion(v, index) {
  if (
    !plain(v) ||
    v.version !== index + 1 ||
    typeof v.savedAt !== "string" ||
    !Number.isFinite(Date.parse(v.savedAt)) ||
    !validateLayoutDraft(v.elements)
  )
    fail();
  return {
    version: v.version,
    savedAt: new Date(v.savedAt).toISOString(),
    elements: copyElements(v.elements),
  };
}
export function readLayoutLibrary(raw) {
  if (raw == null) return { schema: LAYOUT_LIBRARY_SCHEMA, designs: [] };
  if (
    !plain(raw) ||
    raw.schema !== LAYOUT_LIBRARY_SCHEMA ||
    !Array.isArray(raw.designs) ||
    raw.designs.length > 40 ||
    new TextEncoder().encode(JSON.stringify(raw)).length > MAX_LAYOUT_BYTES
  )
    fail();
  const ids = new Set(),
    names = new Set();
  const designs = raw.designs.map((d) => {
    if (
      !plain(d) ||
      !idOk(d.id) ||
      !nameOk(d.name) ||
      ids.has(d.id) ||
      names.has(d.name.toLowerCase()) ||
      !Array.isArray(d.versions) ||
      !d.versions.length ||
      d.versions.length > 20
    )
      fail();
    ids.add(d.id);
    names.add(d.name.toLowerCase());
    return { id: d.id, name: d.name, versions: d.versions.map(cleanVersion) };
  });
  return { schema: LAYOUT_LIBRARY_SCHEMA, designs };
}
export function saveLayoutVersion(raw, { id, name, elements, expectedVersion = 0, now = new Date() }) {
  const lib = readLayoutLibrary(raw),
    old = lib.designs.find((d) => d.id === id);
  if (!idOk(id) || !nameOk(name) || !validateLayoutDraft(elements)) fail();
  if ((old?.versions.length ?? 0) !== expectedVersion) throw Error("Draft changed. Reload the library before saving.");
  if (old && old.name !== name) throw Error("Use Save as new to create a design with a different name.");
  if (lib.designs.some((d) => d.id !== id && d.name.toLowerCase() === name.toLowerCase()))
    throw Error("A draft with that name already exists.");
  const version = {
    version: expectedVersion + 1,
    savedAt: now.toISOString(),
    elements: copyElements(elements),
  };
  return readLayoutLibrary({
    schema: LAYOUT_LIBRARY_SCHEMA,
    designs: [...lib.designs.filter((d) => d.id !== id), { id, name, versions: [...(old?.versions ?? []), version] }],
  });
}
export function mergeLayoutLibraries(local, incoming) {
  const a = readLayoutLibrary(local),
    b = readLayoutLibrary(incoming);
  for (const d of b.designs) {
    const old = a.designs.find((x) => x.id === d.id);
    if (old) {
      if (
        old.name !== d.name ||
        JSON.stringify(old.versions.slice(0, Math.min(old.versions.length, d.versions.length))) !==
          JSON.stringify(d.versions.slice(0, Math.min(old.versions.length, d.versions.length)))
      )
        throw Error("Conflicting draft history. Existing drafts were not changed.");
      if (d.versions.length > old.versions.length) a.designs = a.designs.map((x) => (x.id === d.id ? d : x));
    } else a.designs.push(d);
  }
  return readLayoutLibrary(a);
}
export function parseLayoutLibrary(text) {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > MAX_LAYOUT_BYTES) fail();
  const raw = JSON.parse(text);
  if (raw == null) fail();
  return readLayoutLibrary(raw);
}
