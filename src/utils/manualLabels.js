// ST-C01 / ST-R06C: manual labels. A rack, shelf, case or location label made from typed text, with no Library item
// behind it. It prints on the approved label sizes through the same queue, planner and history as equipment labels.
//
// A manual label is never added to the Library and never becomes an equipment identity:
// - its code must not be a Library SKU, so a scan can never mistake it for a piece of gear;
// - its QR holds the bare code, never a shop link (see labelShopLink in tokens.js);
// - numbering it (BR-0007 to BR-0010) keeps the leading zeros typed in the code, through the existing
//   sequence settings, and mints nothing in the Library.
// Plain data and functions, so the rules can be tested on their own.

import { labelCountFor, makeSequencedSku } from "../config/tokens.js";
import { normalizeSku } from "./importUtils.js";

export const MANUAL_CATEGORY = "Manual";

export const MANUAL_LIMITS = Object.freeze({
  titleChars: 60,
  badgeChars: 16,
  codeChars: 32,
  labels: 500,
});

// Letters, digits and - _ . / only. Every scanner, barcode and QR reads these the same way, and none of them is the
// "#" the print history uses between a code and its copy number.
const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

/** True for a label made in manual mode rather than from a Library item. */
export function isManualItem(item) {
  return item?.manual === true;
}

/** The item a manual label prints. Text is trimmed and cut to the limits; nothing else is added. */
export function manualLabelItem({ title = "", badge = "", code = "" } = {}) {
  const sku = String(code ?? "").trim();
  return {
    id: `manual:${sku}`,
    manual: true,
    name: String(title ?? "")
      .trim()
      .slice(0, MANUAL_LIMITS.titleChars),
    sku,
    category: MANUAL_CATEGORY,
    badge: String(badge ?? "")
      .trim()
      .slice(0, MANUAL_LIMITS.badgeChars),
  };
}

/** Every code the labels print: one code repeated as copies, or one code per label when numbered. */
export function manualLabelCodes(item, qty, sequenceConfig) {
  const count = Math.max(1, parseInt(qty, 10) || 1);
  if (!sequenceConfig?.enabled) return [String(item?.sku ?? "").trim()];
  return Array.from({ length: count }, (_, i) => makeSequencedSku(item?.sku, sequenceConfig, i));
}

/**
 * Why these manual labels cannot be queued or printed, as sentences; empty when they can.
 * fields: what was typed ({ title, badge, code }). items: the Library, whose SKUs a manual code must not reuse.
 */
export function manualLabelProblems(fields = {}, { qty = 1, sequenceConfig, items = [] } = {}) {
  const problems = [];
  const title = String(fields.title ?? "").trim();
  const badge = String(fields.badge ?? "").trim();
  const code = String(fields.code ?? "").trim();
  const count = parseInt(qty, 10);

  if (!title) problems.push("Type the label text.");
  else if (title.length > MANUAL_LIMITS.titleChars)
    problems.push(`Keep the label text to ${MANUAL_LIMITS.titleChars} characters.`);
  if (badge.length > MANUAL_LIMITS.badgeChars)
    problems.push(`Keep the corner word to ${MANUAL_LIMITS.badgeChars} characters.`);
  if (!code) problems.push("Type a code. The QR or barcode holds it.");
  else if (code.length > MANUAL_LIMITS.codeChars)
    problems.push(`Keep the code to ${MANUAL_LIMITS.codeChars} characters.`);
  else if (!CODE_PATTERN.test(code))
    problems.push("Use only letters, digits and - _ . / in the code, starting with a letter or digit.");
  if (!Number.isInteger(count) || count < 1) problems.push("Choose at least 1 label.");
  else if (count > MANUAL_LIMITS.labels) problems.push(`Print at most ${MANUAL_LIMITS.labels} manual labels at once.`);
  if (problems.length) return problems;

  const codes = manualLabelCodes(manualLabelItem({ title, badge, code }), count, sequenceConfig);
  const malformed = codes.find((c) => !CODE_PATTERN.test(c));
  if (malformed) problems.push(`Numbering makes an invalid manual code: ${malformed}.`);
  const tooLong = codes.find((c) => c.length > MANUAL_LIMITS.codeChars);
  if (tooLong) problems.push(`Numbering makes ${tooLong}, longer than ${MANUAL_LIMITS.codeChars} characters.`);

  const library = new Map();
  for (const item of items) {
    const key = normalizeSku(item?.sku);
    if (key && !library.has(key)) library.set(key, item);
    const count = Math.min(labelCountFor(item), 500);
    if (count > 1) {
      for (let i = 0; i < count; i++) {
        const unitKey = normalizeSku(makeSequencedSku(item.sku, { enabled: true }, i));
        if (unitKey && !library.has(unitKey)) library.set(unitKey, item);
      }
    }
  }
  const taken = codes.filter((c) => library.has(normalizeSku(c)));
  if (taken.length) {
    const first = taken[0];
    const owner = library.get(normalizeSku(first));
    const more = taken.length > 1 ? ` and ${taken.length - 1} more` : "";
    problems.push(
      `${first}${more} ${taken.length > 1 ? "are" : "is"} already the SKU of "${owner?.name || "a Library item"}". Use a code that no equipment uses, so a scan cannot mistake this label for gear.`
    );
  }
  return problems;
}
