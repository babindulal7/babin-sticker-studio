// Saved manual labels: a rack, shelf or case label kept so it can be printed again without typing it. Part of ST-C07
// (reusable labels) for manual labels only. A saved label holds what was typed and the approved size it was saved
// with; it is never a Library item and holds no history of its own (prints are in the job history as usual).
//
// Stored under STORE_KEYS.manualLabels as { version, labels }, newest first. One entry per code, so saving a label
// with a code already saved replaces it. Plain data and functions, so the rules can be tested on their own.

import { TEMPLATES } from "../config/tokens.js";
import { normalizeSku } from "./importUtils.js";
import { manualLabelItem, manualLabelProblems } from "./manualLabels.js";
import { validateCustomQrUrl } from "./qrIdentity.js";

export const SAVED_MANUAL_VERSION = 1;
export const SAVED_MANUAL_LIMIT = 50;

const isPlain = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const cleanMetaText = (v, max = 60) => {
  if (typeof v !== "string") return "";
  const t = v.trim();
  if (!t || t.length > max || /[\x00-\x1f\x7f]/.test(t)) return "";
  return t;
};

function cleanHierarchy(raw) {
  if (!isPlain(raw)) return undefined;
  const out = {};
  for (const key of ["warehouse", "rack", "shelf", "bin"]) {
    const val = cleanMetaText(raw[key], 30);
    if (val) out[key] = val;
  }
  return Object.keys(out).length ? out : undefined;
}

function cleanMarketing(raw) {
  if (!isPlain(raw)) return undefined;
  const out = {};
  const message = cleanMetaText(raw.message, 80);
  const contact = cleanMetaText(raw.contact, 60);
  const campaign = cleanMetaText(raw.campaign, 40);
  if (message) out.message = message;
  if (contact) out.contact = contact;
  if (campaign) out.campaign = campaign;
  if (typeof raw.website === "string" && raw.website.trim()) {
    const check = validateCustomQrUrl(raw.website.trim());
    if (check.ok) out.website = check.url;
  }
  return Object.keys(out).length ? out : undefined;
}

/** One saved entry, cleaned, or null when it is not a manual label that could print. */
function cleanEntry(raw) {
  if (!isPlain(raw)) return null;
  const item = manualLabelItem(raw);
  if (manualLabelProblems({ title: item.name, badge: item.badge, code: item.sku }).length) return null;
  const savedAt = typeof raw.savedAt === "string" && !Number.isNaN(Date.parse(raw.savedAt)) ? raw.savedAt : null;
  const section = raw.section === "location" || raw.section === "other" ? raw.section : undefined;
  const category = cleanMetaText(raw.category, 30) || undefined;
  const hierarchy = cleanHierarchy(raw.hierarchy);
  const marketing = cleanMarketing(raw.marketing);
  return {
    title: item.name,
    badge: item.badge,
    code: item.sku,
    // Only an approved size is kept; a custom size stays preview-only, so it is never saved here.
    templateId: typeof raw.templateId === "string" && TEMPLATES[raw.templateId] ? raw.templateId : null,
    savedAt,
    ...(section ? { section } : {}),
    ...(category ? { category } : {}),
    ...(hierarchy ? { hierarchy } : {}),
    ...(marketing ? { marketing } : {}),
  };
}

/**
 * The saved manual labels from storage. Anything that is not a valid entry is left out, and a second entry with the
 * same code (in any case) is dropped, so a hand-edited or older file never breaks the Designer.
 */
export function readSavedManualLabels(raw) {
  const list = isPlain(raw) && Array.isArray(raw.labels) ? raw.labels : [];
  const seen = new Set();
  const labels = [];
  for (const entry of list) {
    const clean = cleanEntry(entry);
    if (!clean) continue;
    const key = normalizeSku(clean.code);
    if (seen.has(key)) continue;
    seen.add(key);
    labels.push(clean);
    if (labels.length >= SAVED_MANUAL_LIMIT) break;
  }
  return { version: SAVED_MANUAL_VERSION, labels };
}

/**
 * The store with this label saved at the top. A saved label with the same code is replaced. Throws an Error with
 * the first reason when the label could not print (no text, a bad code, or a code the Library already uses), and
 * when the list is full of other labels.
 */
export function saveManualLabel(store, fields = {}, { items = [], now = new Date() } = {}) {
  const problems = manualLabelProblems(fields, { qty: 1, items });
  if (problems.length) throw new Error(problems[0]);
  const entry = cleanEntry({ ...fields, savedAt: now.toISOString() });
  const current = readSavedManualLabels(store).labels;
  const others = current.filter((l) => normalizeSku(l.code) !== normalizeSku(entry.code));
  if (others.length >= SAVED_MANUAL_LIMIT)
    throw new Error(`You have ${SAVED_MANUAL_LIMIT} saved labels. Remove one before saving another.`);
  return { version: SAVED_MANUAL_VERSION, labels: [entry, ...others] };
}

/** The store without the saved label that has this code. */
export function removeSavedManualLabel(store, code) {
  const key = normalizeSku(code);
  const labels = readSavedManualLabels(store).labels.filter((l) => normalizeSku(l.code) !== key);
  return { version: SAVED_MANUAL_VERSION, labels };
}
