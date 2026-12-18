// Dual-purpose QR identity, URL validation, payload generation, printability checks, and scan resolution.
//
// QR-01: Default payload is a standard HTTPS URL with a permanent, opaque, high-entropy token mapped to an
// immutable asset/unit identity (e.g. https://babinrentals.com/e/7Kp4mN9xQ2aB).
// - No private data, credentials, bookings, financials, or customer records are encoded in the QR.
// - Tokens stay stable across name/SKU/template/location edits and retired tokens are never reassigned.
// - Origin and route are strictly validated on both generation and scan parsing.

import QRCode from "qrcode";
import {
  layoutTemplate,
  labelQrContent,
  labelQrValue,
  codeQuietZoneMm,
  labelPadMm,
  qrOuterMm,
  QR_FRAME_MM,
  isRoundTemplate,
} from "../config/tokens.js";
import { SIDE_LOGO_TEMPLATE_IDS, qrGapMm, qrMarginModules, qrQuietTarget, sideLogoQrGeometry } from "./codeGeometry.js";

export const QR_SETTINGS_VERSION = 2;

export const DEFAULT_QR_BASE_URL = "https://babinrentals.com";
export const DEFAULT_QR_ROUTE_PREFIX = "/e/";

export const QR_RESOLVER_STATUS = {
  unverified: "unverified",
  staging: "staging",
  verified: "verified",
};

export const QR_MODES = ["dual-purpose", "sku-only", "website-only", "custom-url"];
export const QR_ERROR_LEVELS = ["L", "M", "Q", "H"];
export const QR_SIZE_PRESETS = ["auto", "compact", "standard", "large"];
export const QR_PLACEMENTS = ["right", "left"];

export const QR_ENTITY_TYPES = ["equipment_unit", "equipment_product", "rack", "shelf", "case", "location"];

export const INTERNAL_ONLY_ENTITY_TYPES = new Set(["rack", "shelf", "location"]);

// Unambiguous Base58-like alphabet (no 0, O, I, l) for compact, human-safe opaque tokens (~70 bits at 12 chars).
const TOKEN_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export const QR_TOKEN_MIN_LENGTH = 8;
export const QR_TOKEN_MAX_LENGTH = 24;
export const QR_TOKEN_DEFAULT_LENGTH = 12;
export const QR_TOKEN_REGEX = /^[A-Za-z0-9]{8,24}$/;

export const DEFAULT_QR_DESIGN_CONFIG = {
  version: QR_SETTINGS_VERSION,
  mode: "dual-purpose",
  errorCorrectionLevel: "M",
  sizePreset: "auto",
  placement: "right",
  customUrl: "",
  showQr: true,
  showName: true,
  showSku: true,
  showSerial: true,
  showBrand: true,
  showWebsite: true,
};

const QR_SIZE_MULTIPLIER = {
  auto: 1,
  compact: 0.86,
  standard: 1,
  large: 1.12,
};

function stripControlChars(raw) {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
}

function normalizeRoutePrefix(prefix) {
  const raw = stripControlChars(prefix || DEFAULT_QR_ROUTE_PREFIX);
  if (!raw) return DEFAULT_QR_ROUTE_PREFIX;
  let p = raw.startsWith("/") ? raw : `/${raw}`;
  if (!p.endsWith("/")) p += "/";
  return /^\/[a-z0-9/_-]+\/$/i.test(p) ? p : DEFAULT_QR_ROUTE_PREFIX;
}

/**
 * Validates an approved HTTPS base URL (exact origin only, no credentials, no path/query/hash, no unsafe scheme).
 * Localhost/127.0.0.1 over http is accepted only when `allowLocalhost` is explicitly true (staging/dev).
 */
export function validateQrBaseUrl(rawUrl, { allowLocalhost = false } = {}) {
  const cleaned = stripControlChars(rawUrl);
  if (!cleaned) {
    return { ok: false, origin: null, error: "QR base URL is required." };
  }
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    return { ok: false, origin: null, error: "QR base URL must be a valid URL (e.g. https://babinrentals.com)." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, origin: null, error: "QR base URL must not contain credentials." };
  }
  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(allowLocalhost && isLocal && parsed.protocol === "http:")) {
    return { ok: false, origin: null, error: "QR base URL must use HTTPS." };
  }
  if ((parsed.pathname && parsed.pathname !== "/") || parsed.search || parsed.hash) {
    return { ok: false, origin: null, error: "QR base URL must be an origin only (no path, query or hash)." };
  }
  if (!parsed.hostname || parsed.hostname.includes("..") || parsed.hostname.startsWith("xn--")) {
    return { ok: false, origin: null, error: "QR base URL hostname is not allowed." };
  }
  return { ok: true, origin: parsed.origin.toLowerCase(), error: null };
}

/**
 * Validates an explicit opt-in Custom URL (QR-03). Must be HTTPS (no javascript:, data:, file:, credentials).
 */
export function validateCustomQrUrl(rawUrl) {
  const cleaned = stripControlChars(rawUrl);
  if (!cleaned) return { ok: false, url: "", error: "Enter an HTTPS URL for Custom URL mode." };
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    return { ok: false, url: "", error: "Custom URL must be a valid HTTPS URL." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, url: "", error: "Custom URL must use HTTPS (unsafe schemes are blocked)." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, url: "", error: "Custom URL must not include credentials." };
  }
  return { ok: true, url: parsed.toString(), error: null };
}

/** True when a token matches the opaque QR token format. */
export function isValidQrToken(token) {
  return typeof token === "string" && QR_TOKEN_REGEX.test(token);
}

/**
 * Generates a high-entropy opaque QR token not present in `existingTokens`.
 * Requires Web Crypto; never creates a permanent token from non-cryptographic randomness.
 */
export function generateQrToken(existingTokens = new Set(), length = QR_TOKEN_DEFAULT_LENGTH) {
  const used = existingTokens instanceof Set ? existingTokens : new Set(existingTokens || []);
  const targetLen = Math.max(
    QR_TOKEN_MIN_LENGTH,
    Math.min(QR_TOKEN_MAX_LENGTH, Math.floor(length) || QR_TOKEN_DEFAULT_LENGTH)
  );

  if (!globalThis.crypto?.getRandomValues) throw new Error("Secure random generation is unavailable.");
  const limit = 256 - (256 % TOKEN_ALPHABET.length);
  for (let attempt = 0; attempt < 64; attempt++) {
    let token = "";
    // Rejection sampling avoids modulo bias. Bound attempts even if the random source fails.
    for (let batch = 0; batch < 64 && token.length < targetLen; batch++) {
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(targetLen));
      for (const byte of bytes) {
        if (byte < limit && token.length < targetLen) token += TOKEN_ALPHABET[byte % TOKEN_ALPHABET.length];
      }
    }
    if (token.length === targetLen && !used.has(token)) return token;
  }
  throw new Error("Could not generate a unique QR token.");
}

/**
 * Builds the canonical HTTPS dual-purpose QR URL for a permanent token.
 * Example: https://babinrentals.com/e/7Kp4mN9xQ2aB
 */
export function buildDualPurposeQrUrl(
  token,
  { baseUrl = DEFAULT_QR_BASE_URL, routePrefix = DEFAULT_QR_ROUTE_PREFIX, allowLocalhost = false } = {}
) {
  if (!isValidQrToken(token)) return "";
  const checked = validateQrBaseUrl(baseUrl, { allowLocalhost });
  if (!checked.ok) return "";
  const prefix = normalizeRoutePrefix(routePrefix);
  return `${checked.origin}${prefix}${token}`;
}

/**
 * Collects every active and retired QR token across an inventory list so new tokens never collide.
 */
export function collectKnownQrTokens(items = [], retiredTokens = []) {
  const tokens = new Set();
  for (const t of retiredTokens || []) {
    if (isValidQrToken(t)) tokens.add(t);
  }
  for (const item of items || []) {
    if (isValidQrToken(item?.qrToken)) tokens.add(item.qrToken);
    if (item?.unitQrTokens && typeof item.unitQrTokens === "object") {
      for (const t of Object.values(item.unitQrTokens)) {
        if (isValidQrToken(t)) tokens.add(t);
      }
    }
  }
  return tokens;
}

/**
 * Idempotently ensures an inventory item has a permanent opaque `qrToken` and valid `entityType`.
 * Never modifies existing `qrToken`, `sku`, `serial_number`, `id`, or `quantity`.
 * Never reassigns a retired token.
 */
export function ensureItemQrIdentity(item, { usedTokens = new Set(), retiredTokens = [] } = {}) {
  if (!item || typeof item !== "object") return item;
  const retired = retiredTokens instanceof Set ? retiredTokens : new Set(retiredTokens || []);
  const entityType = QR_ENTITY_TYPES.includes(item.entityType) ? item.entityType : "equipment_unit";
  const existing = item.qrToken;
  if (isValidQrToken(existing) && !retired.has(existing)) {
    usedTokens.add(existing);
    if (item.entityType === entityType) return item;
    return { ...item, entityType };
  }
  const blocked = new Set([...usedTokens, ...retired]);
  const token = generateQrToken(blocked);
  usedTokens.add(token);
  return {
    ...item,
    qrToken: token,
    entityType,
  };
}

/**
 * Idempotent bulk token assignment for an inventory array.
 * Running twice produces identical tokens and never duplicates items or tokens.
 */
export function ensureBulkQrIdentities(items = [], retiredTokens = []) {
  const retired = new Set((retiredTokens || []).filter(isValidQrToken));
  // Check every existing identity before assigning anything. A duplicate printed code must be reconciled,
  // not silently moved to a different asset. Reserve tokens on later rows and on individual units.
  const used = new Set(retired);
  for (const item of items || []) {
    const tokens = [item?.qrToken, ...Object.values(item?.unitQrTokens || {})].filter(isValidQrToken);
    for (const token of tokens) {
      if (used.has(token))
        throw new Error("Existing QR tokens conflict. Review their identities before assigning links.");
      used.add(token);
    }
  }
  let changed = false;
  const next = (items || []).map((item) => {
    const existing = item?.qrToken;
    if (isValidQrToken(existing)) {
      const entityType = QR_ENTITY_TYPES.includes(item.entityType) ? item.entityType : "equipment_unit";
      if (item.entityType === entityType) return item;
      changed = true;
      return { ...item, entityType };
    }
    const token = generateQrToken(used);
    used.add(token);
    changed = true;
    return {
      ...item,
      qrToken: token,
      entityType: QR_ENTITY_TYPES.includes(item?.entityType) ? item.entityType : "equipment_unit",
    };
  });
  return { items: changed ? next : items, changed };
}

/**
 * Ensures distinct, stable, permanent per-unit tokens when multiple physical units share a product SKU.
 * `unitKeys` is an array of unit identifiers (e.g. ["1", "2", "3"] or ["CAM-FX3-01", "CAM-FX3-02"]).
 * Reprinting the same unit reuses its exact existing token.
 */
export function ensureUnitQrTokens(item, unitKeys = [], { usedTokens = new Set(), retiredTokens = [] } = {}) {
  if (!item || typeof item !== "object") return { item, tokensByUnit: {}, changed: false };
  const retired = retiredTokens instanceof Set ? retiredTokens : new Set(retiredTokens || []);
  const blocked = new Set([...usedTokens, ...retired]);
  if (isValidQrToken(item.qrToken)) blocked.add(item.qrToken);

  const existingMap = item.unitQrTokens && typeof item.unitQrTokens === "object" ? { ...item.unitQrTokens } : {};
  for (const t of Object.values(existingMap)) {
    if (isValidQrToken(t)) blocked.add(t);
  }

  let changed = false;
  const tokensByUnit = { ...existingMap };
  for (const rawKey of unitKeys) {
    const unitKey = String(rawKey ?? "").trim();
    if (!unitKey) continue;
    const current = tokensByUnit[unitKey];
    if (isValidQrToken(current) && !retired.has(current)) {
      usedTokens.add(current);
      continue;
    }
    const token = generateQrToken(blocked);
    blocked.add(token);
    usedTokens.add(token);
    tokensByUnit[unitKey] = token;
    changed = true;
  }

  return {
    item: changed ? { ...item, unitQrTokens: tokensByUnit } : item,
    tokensByUnit,
    changed,
  };
}

/**
 * Normalizes a QR design config object, preserving legacy templates without version >= 2.
 */
export function normalizeQrDesignConfig(config) {
  if (!config || typeof config !== "object") return null;
  const mode = QR_MODES.includes(config.mode) ? config.mode : DEFAULT_QR_DESIGN_CONFIG.mode;
  const errorCorrectionLevel = QR_ERROR_LEVELS.includes(config.errorCorrectionLevel)
    ? config.errorCorrectionLevel
    : DEFAULT_QR_DESIGN_CONFIG.errorCorrectionLevel;
  const sizePreset = QR_SIZE_PRESETS.includes(config.sizePreset)
    ? config.sizePreset
    : DEFAULT_QR_DESIGN_CONFIG.sizePreset;
  const placement = QR_PLACEMENTS.includes(config.placement) ? config.placement : DEFAULT_QR_DESIGN_CONFIG.placement;
  return {
    version: Number(config.version) >= QR_SETTINGS_VERSION ? Number(config.version) : QR_SETTINGS_VERSION,
    mode,
    errorCorrectionLevel,
    sizePreset,
    placement,
    customUrl: typeof config.customUrl === "string" ? config.customUrl.trim() : "",
    showQr: config.showQr !== false,
    showName: config.showName !== false,
    showSku: config.showSku !== false,
    showSerial: config.showSerial !== false,
    showBrand: config.showBrand !== false,
    showWebsite: config.showWebsite !== false,
  };
}

/** The saved product link on an item. An explicit `qr_url` (even blank) wins; `product_url`/`public_url` come from older Designer saves. */
export function savedProductUrl(item) {
  const raw = item?.qr_url != null ? item.qr_url : (item?.product_url ?? item?.public_url ?? "");
  return String(raw).trim();
}

/**
 * True when an item has a saved product link that is not a valid HTTPS link. An item with no link is not flagged:
 * its label can still carry a permanent QR link or its SKU.
 */
export function hasBadProductLink(item) {
  const raw = savedProductUrl(item);
  return raw !== "" && !validateCustomQrUrl(raw).ok;
}

/**
 * Checks a link against what a sticker QR accepts: HTTPS, the approved shop origin, and a /products/<handle> page.
 * Returns the reason when it is refused, so the Designer can tell the user instead of silently printing the SKU.
 */
export function validateSavedProductUrl(rawUrl, { baseUrl = DEFAULT_QR_BASE_URL } = {}) {
  const approved = validateQrBaseUrl(baseUrl);
  if (!approved.ok) return { ok: false, url: "", error: approved.error };
  const checked = validateCustomQrUrl(rawUrl);
  if (!checked.ok) return checked;
  const url = new URL(checked.url);
  if (url.origin.toLowerCase() !== approved.origin) {
    return { ok: false, url: "", error: `The link must be on ${approved.origin} to be stored in the QR.` };
  }
  if (!/^\/products\/[^/]+\/?$/.test(url.pathname)) {
    return { ok: false, url: "", error: `Use a product page link like ${approved.origin}/products/<product-name>.` };
  }
  return { ok: true, url: checked.url, error: null };
}

// Public product labels use only explicitly saved same-shop product links.
// Permanent tokens are retained for existing stickers and scan resolution.
export function savedProductQrPayload(item, templateId, { baseUrl = DEFAULT_QR_BASE_URL, includeSku = true } = {}) {
  const sku = labelQrValue(item?.sku);
  if (!sku || item?.manual || INTERNAL_ONLY_ENTITY_TYPES.has(item?.entityType)) return sku;
  const approved = validateQrBaseUrl(baseUrl);
  if (!approved.ok) return sku;
  try {
    const url = new URL(savedProductUrl(item));
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.origin.toLowerCase() !== approved.origin ||
      !/^\/products\/[^/]+\/?$/.test(url.pathname)
    )
      return sku;
    url.hash = "";
    if (includeSku) url.searchParams.set("sku", sku);
    else url.searchParams.delete("sku");
    return url.toString();
  } catch {
    return sku;
  }
}

/**
 * Resolves the exact string payload to encode into a sticker's QR code.
 * The direct product link does not depend on permanent token resolver availability.
 */
export function resolveQrPayload({ item, templateId, settings = null, qrConfig = null } = {}) {
  const sku = labelQrValue(item?.sku);
  if (item?.manual === true || INTERNAL_ONLY_ENTITY_TYPES.has(item?.entityType)) return sku;
  const config = qrConfig ? normalizeQrDesignConfig(qrConfig) : null;
  const mode = config?.mode || settings?.qrMode || null;
  const baseUrl = settings?.qrBaseUrl || DEFAULT_QR_BASE_URL;

  if (mode === "sku-only") return sku;

  if (mode === "website-only") {
    return savedProductQrPayload(item, templateId, { baseUrl, includeSku: false });
  }

  if (mode === "custom-url") {
    const checked = validateCustomQrUrl(config?.customUrl ?? "");
    return checked.ok ? checked.url : "";
  }

  if (mode === "dual-purpose") {
    return savedProductQrPayload(item, templateId, { baseUrl });
  }

  // Preserve the unmigrated template path until its consumers are migrated.
  return item?.sku ? labelQrContent(item, templateId, { website: settings?.website }) : sku;
}

/**
 * Validates QR printability at the selected physical label dimensions, error-correction level, and payload density.
 * Warns before silently producing unreadable QR codes (QR-03).
 */
export function validateQrPrintability({
  payload,
  templateId,
  theme = "light",
  hasContents = false,
  errorCorrectionLevel = "M",
  sizePreset = "auto",
  paperSize = "A4",
  rollDpi = 203,
} = {}) {
  const value = stripControlChars(payload);
  const t = layoutTemplate(templateId);
  const ec = QR_ERROR_LEVELS.includes(errorCorrectionLevel) ? errorCorrectionLevel : "M";
  const mult = QR_SIZE_MULTIPLIER[sizePreset] ?? 1;

  const isRoll = paperSize === "Roll";
  const dpi = Number.isFinite(rollDpi) && rollDpi > 0 ? rollDpi : 203;
  const minModuleMm = isRoll ? Math.round((3 * 25.4 * 1000) / dpi) / 1000 : 0.25;

  if (!value) {
    return {
      ok: false,
      level: "error",
      version: null,
      modules: null,
      moduleMm: 0,
      quietModules: 0,
      targetQuietModules: t ? qrQuietTarget(t.h) : 4,
      minModuleMm,
      issues: ["QR payload is empty or invalid."],
    };
  }
  if (!t) {
    return {
      ok: false,
      level: "error",
      version: null,
      modules: null,
      moduleMm: 0,
      quietModules: 0,
      targetQuietModules: 4,
      minModuleMm: 0.25,
      issues: ["Unknown sticker template."],
    };
  }

  let qr;
  try {
    qr = QRCode.create(value, { errorCorrectionLevel: ec });
  } catch {
    return {
      ok: false,
      level: "error",
      version: null,
      modules: null,
      moduleMm: 0,
      quietModules: 0,
      targetQuietModules: qrQuietTarget(t.h),
      minModuleMm,
      issues: ["QR payload is too long to encode at this error-correction level."],
    };
  }

  const modules = qr.modules.size;
  const version = Math.round((modules - 17) / 4);
  const sideGeometry =
    sizePreset === "auto"
      ? sideLogoQrGeometry(t.id, value, { theme, errorCorrectionLevel: ec, paperSize, rollDpi: dpi })
      : null;
  const effectiveHasContents = t.h >= 45 && hasContents;
  const usesSizePreset = SIDE_LOGO_TEMPLATE_IDS.includes(t.id)
    ? sizePreset !== "auto"
    : !isRoundTemplate(t) && !["t1", "t1l", "t2", "tc", "tsq"].includes(t.id);
  const pad = labelPadMm(t, effectiveHasContents);
  const inner = t.h - pad * 2;
  const baseOuterMm = qrOuterMm(t.id, { hasContents: effectiveHasContents });
  const outerMm = usesSizePreset && baseOuterMm > 0 ? Math.min(inner, baseOuterMm * mult) : baseOuterMm;
  const gapMm = qrGapMm(t, theme);
  const inset = theme !== "dark" && t.id !== "t1" ? gapMm + QR_FRAME_MM : codeQuietZoneMm(theme, t.h);
  const drawMm = sideGeometry?.drawMm ?? Math.max(0, outerMm - 2 * inset);
  const targetQuietModules = qrQuietTarget(t.h);
  const marginModules =
    sideGeometry?.marginModules ?? qrMarginModules({ drawMm, gapMm, modules, target: targetQuietModules });
  const moduleMm = drawMm > 0 ? drawMm / (modules + 2 * marginModules) : 0;
  const quietMm = gapMm + marginModules * moduleMm;
  const quietModules = moduleMm > 0 ? quietMm / moduleMm : 0;

  const issues = [];
  // The issues that can stop a scan. The rest is advice.
  const problems = [];
  let level = "ok";

  if (drawMm <= 0) {
    issues.push("This template does not have space for a QR code.");
    problems.push(...issues);
    level = "error";
  } else {
    if (moduleMm < minModuleMm - 1e-6) {
      issues.push(
        `QR squares are ${moduleMm.toFixed(2)} mm (minimum ${minModuleMm.toFixed(2)} mm for ${isRoll ? `${dpi} dpi roll` : "sheet"}). Use a larger sticker, shorter payload, or lower error correction.`
      );
      problems.push(...issues);
      level = moduleMm < minModuleMm * 0.72 ? "error" : "warn";
    }
    if (quietModules < 4 - 1e-6) {
      issues.push(
        `Quiet zone is ${quietModules.toFixed(1)} modules on this small label (ISO QR standard recommends 4 modules). Verify with a physical test print.`
      );
      if (level === "ok") level = "warn";
    }
    if (version >= 5) {
      issues.push(`Dense QR (Version ${version}, ${modules}x${modules} modules). Shorter payloads scan faster.`);
      if (level === "ok") level = "warn";
    }
  }

  return {
    ok: level !== "error",
    level,
    version,
    modules,
    moduleMm,
    quietModules,
    targetQuietModules,
    minModuleMm,
    marginModules,
    issues,
    problems,
  };
}

/**
 * Parses and strictly validates an incoming QR or barcode scan string.
 * Rejects lookalike origins, unsafe schemes, malformed tokens, and unsupported routes.
 */
export function parseQrPayload(
  rawInput,
  {
    approvedBaseUrl = DEFAULT_QR_BASE_URL,
    routePrefix = DEFAULT_QR_ROUTE_PREFIX,
    allowLocalhost = false,
    allowLegacyShopLinks = true,
    allowLegacyRawSku = true,
  } = {}
) {
  const cleaned = stripControlChars(rawInput);
  if (!cleaned) {
    return { valid: false, kind: "empty", raw: String(rawInput ?? ""), error: "Empty scan input." };
  }

  // Block dangerous schemes immediately (javascript:, data:, vbscript:, file:, etc.)
  const schemeMatch = cleaned.match(/^([a-z][a-z0-9+.-]*):/i);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== "https" && scheme !== "http") {
      return {
        valid: false,
        kind: "unsafe_scheme",
        raw: cleaned,
        error: `Blocked unsafe URL scheme "${scheme}:".`,
      };
    }

    let parsed;
    try {
      parsed = new URL(cleaned);
    } catch {
      return { valid: false, kind: "malformed_url", raw: cleaned, error: "Malformed URL." };
    }

    if (parsed.username || parsed.password) {
      return { valid: false, kind: "unsafe_url", raw: cleaned, error: "Blocked URL containing credentials." };
    }

    const approved = validateQrBaseUrl(approvedBaseUrl, { allowLocalhost });
    if (!approved.ok) {
      return { valid: false, kind: "unconfigured_origin", raw: cleaned, error: approved.error };
    }

    const scannedOrigin = parsed.origin.toLowerCase();
    const isLocalHttp = allowLocalhost && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (parsed.protocol !== "https:" && !isLocalHttp) {
      return { valid: false, kind: "unsafe_scheme", raw: cleaned, error: "Blocked non-HTTPS QR link." };
    }

    // Strict origin comparison — prevents babinrentals.com.evil.com, www lookalikes unless exact match.
    const approvedHostNoWww = new URL(approved.origin).hostname.replace(/^www\./, "");
    const scannedHostNoWww = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const exactOriginMatch = scannedOrigin === approved.origin;
    const legacyWwwMatch =
      allowLegacyShopLinks &&
      parsed.protocol === new URL(approved.origin).protocol &&
      parsed.port === new URL(approved.origin).port &&
      scannedHostNoWww === approvedHostNoWww;

    if (!exactOriginMatch && !legacyWwwMatch) {
      return {
        valid: false,
        kind: "hostile_origin",
        raw: cleaned,
        url: parsed.toString(),
        error: `Rejected unapproved origin "${parsed.origin}". Expected "${approved.origin}".`,
      };
    }

    const prefix = normalizeRoutePrefix(routePrefix);
    if (parsed.pathname.startsWith(prefix)) {
      if (!exactOriginMatch) {
        return {
          valid: false,
          kind: "hostile_origin",
          raw: cleaned,
          url: parsed.toString(),
          error: `Rejected non-canonical origin "${parsed.origin}" for token route.`,
        };
      }
      const rest = parsed.pathname.slice(prefix.length).replace(/\/$/, "");
      if (!rest || rest.includes("/") || !isValidQrToken(rest)) {
        return {
          valid: false,
          kind: "malformed_token",
          raw: cleaned,
          url: parsed.toString(),
          error: "Malformed QR token in URL.",
        };
      }
      return {
        valid: true,
        kind: "dual_purpose_token",
        token: rest,
        url: `${approved.origin}${prefix}${rest}`,
        raw: cleaned,
      };
    }

    if (allowLegacyShopLinks) {
      const skuParam = parsed.searchParams.get("sku");
      if (skuParam && /^\/products\/[^/]+\/?$/i.test(parsed.pathname)) {
        return {
          valid: true,
          kind: "legacy_url",
          sku: stripControlChars(skuParam),
          url: parsed.toString(),
          raw: cleaned,
        };
      }
      const itemPathMatch = parsed.pathname.match(/^\/items\/([^/]+)\/?$/i);
      if (itemPathMatch) {
        let decodedSku;
        try {
          decodedSku = decodeURIComponent(itemPathMatch[1]);
        } catch {
          return {
            valid: false,
            kind: "malformed_url",
            raw: cleaned,
            url: parsed.toString(),
            error: "Malformed percent-encoding in QR path.",
          };
        }
        return {
          valid: true,
          kind: "legacy_url",
          sku: stripControlChars(decodedSku),
          url: parsed.toString(),
          raw: cleaned,
        };
      }
    }

    return {
      valid: false,
      kind: "unsupported_route",
      raw: cleaned,
      url: parsed.toString(),
      error: `Unrecognized QR path "${parsed.pathname}".`,
    };
  }

  if (!allowLegacyRawSku) {
    return { valid: false, kind: "unsupported_format", raw: cleaned, error: "Raw SKU input is disabled." };
  }

  return {
    valid: true,
    kind: "legacy_sku",
    sku: cleaned,
    raw: cleaned,
  };
}

/**
 * Resolves a scanned QR URL or legacy raw SKU against the local inventory list.
 * Returns the standardized QR-02 result envelope with both SKU and approved URL.
 *
 * Status values: "resolved" | "unknown" | "retired" | "ambiguous" | "invalid" | "offline_unresolved"
 */
export function resolveScannedPayload(
  rawInput,
  {
    items = [],
    retiredTokens = [],
    approvedBaseUrl = DEFAULT_QR_BASE_URL,
    routePrefix = DEFAULT_QR_ROUTE_PREFIX,
    allowLocalhost = false,
    role = "staff",
    offline = false,
  } = {}
) {
  const parsed = parseQrPayload(rawInput, { approvedBaseUrl, routePrefix, allowLocalhost });
  if (!parsed.valid) {
    return {
      entityType: null,
      assetId: null,
      sku: null,
      name: null,
      url: parsed.url || null,
      status: "invalid",
      matchKind: parsed.kind,
      message: parsed.error || "Invalid scan input.",
    };
  }

  const retiredSet = new Set((retiredTokens || []).filter(isValidQrToken));

  const formatResolved = (item, { token, unitKey = null, matchKind }) => {
    const entityType = QR_ENTITY_TYPES.includes(item.entityType) ? item.entityType : "equipment_unit";
    const resolvedToken = token || (isValidQrToken(item.qrToken) ? item.qrToken : null);
    const url = resolvedToken
      ? buildDualPurposeQrUrl(resolvedToken, { baseUrl: approvedBaseUrl, routePrefix, allowLocalhost })
      : parsed.url || null;
    const isPublic = role === "public";
    const isInternalOnly = INTERNAL_ONLY_ENTITY_TYPES.has(entityType);

    if (isPublic && isInternalOnly) {
      return {
        entityType,
        assetId: null,
        sku: null,
        name: "Babin Rentals Internal Label",
        url,
        status: "resolved",
        matchKind,
        publicSafeOnly: true,
        message: "This label is for internal Babin Rentals operations.",
      };
    }

    return {
      entityType,
      assetId: isPublic ? null : item.osUnitId || item.id || null,
      sku: unitKey && item.unitQrTokens?.[unitKey] === resolvedToken ? unitKey : item.sku || null,
      name: item.name || null,
      category: item.category || null,
      serialNumber: isPublic ? null : item.serial_number || null,
      url,
      token: resolvedToken,
      status: "resolved",
      matchKind,
      item: isPublic ? null : item,
      message: `Resolved ${item.name || item.sku || "asset"}.`,
    };
  };

  if (parsed.kind === "dual_purpose_token") {
    if (retiredSet.has(parsed.token)) {
      return {
        entityType: null,
        assetId: null,
        sku: null,
        name: null,
        url: parsed.url,
        token: parsed.token,
        status: "retired",
        matchKind: parsed.kind,
        message: "This QR code has been retired and is no longer assigned to active equipment.",
      };
    }

    const matches = [];
    for (const item of items || []) {
      if (item?.qrToken === parsed.token) matches.push({ item, unitKey: null });
      if (item?.unitQrTokens && typeof item.unitQrTokens === "object") {
        for (const [unitKey, token] of Object.entries(item.unitQrTokens)) {
          if (token === parsed.token) matches.push({ item, unitKey });
        }
      }
    }
    if (matches.length === 1) {
      const { item, unitKey } = matches[0];
      return formatResolved(item, { token: parsed.token, unitKey, matchKind: parsed.kind });
    }
    if (matches.length > 1) {
      return {
        entityType: null,
        assetId: null,
        sku: null,
        name: null,
        url: parsed.url,
        token: parsed.token,
        status: "ambiguous",
        matchKind: parsed.kind,
        message: "This token matches more than one identity. Review the QR assignments before using it.",
      };
    }

    return {
      entityType: null,
      assetId: null,
      sku: null,
      name: null,
      url: parsed.url,
      token: parsed.token,
      status: offline ? "offline_unresolved" : "unknown",
      matchKind: parsed.kind,
      message: offline
        ? "Offline: QR link decoded, but this token is not in local cache. Reconnect to resolve."
        : "Unknown QR token: no matching equipment found.",
    };
  }

  // Legacy raw SKU or legacy shop URL (?sku=...)
  const needle = parsed.sku.toLowerCase();
  const matches = (items || []).filter((item) => {
    const skuMatch =
      String(item?.sku ?? "")
        .trim()
        .toLowerCase() === needle;
    const serialMatch = item?.serial_number && String(item.serial_number).trim().toLowerCase() === needle;
    const unitKeyMatch =
      item?.unitQrTokens &&
      typeof item.unitQrTokens === "object" &&
      Object.keys(item.unitQrTokens).some((k) => k.toLowerCase() === needle);
    return skuMatch || serialMatch || unitKeyMatch;
  });

  if (matches.length === 0) {
    return {
      entityType: null,
      assetId: null,
      sku: parsed.sku,
      name: null,
      url: parsed.url || null,
      status: offline ? "offline_unresolved" : "unknown",
      matchKind: parsed.kind,
      message: offline
        ? `Offline: "${parsed.sku}" is not in local cache.`
        : `Unknown code "${parsed.sku}": no matching equipment found.`,
    };
  }

  if (matches.length > 1) {
    return {
      entityType: null,
      assetId: null,
      sku: parsed.sku,
      name: null,
      url: parsed.url || null,
      status: "ambiguous",
      matchKind: parsed.kind,
      matches: matches.map((m) => ({
        assetId: role === "public" ? null : m.osUnitId || m.id || null,
        sku: m.sku,
        name: m.name,
        serialNumber: role === "public" ? null : m.serial_number || null,
      })),
      message: `Ambiguous SKU "${parsed.sku}" matches ${matches.length} items. Select the exact unit or scan its unit QR.`,
    };
  }

  return formatResolved(matches[0], {
    token: isValidQrToken(matches[0].qrToken) ? matches[0].qrToken : null,
    matchKind: parsed.kind,
  });
}

/**
 * Extracts a normalized lookup token or SKU from a raw scanner string for ScanCheck manifest verification.
 * Validates approved origins and rejects unsafe schemes / hostile origins.
 */
export function normalizeScanForVerification(
  raw,
  {
    items = [],
    approvedBaseUrl = DEFAULT_QR_BASE_URL,
    routePrefix = DEFAULT_QR_ROUTE_PREFIX,
    allowLocalhost = false,
  } = {}
) {
  const parsed = parseQrPayload(raw, { approvedBaseUrl, routePrefix, allowLocalhost });
  if (!parsed.valid) {
    // Reject hostile origins / unsafe schemes by returning empty or preserving raw only for non-URLs
    if (parsed.kind === "unsafe_scheme" || parsed.kind === "hostile_origin" || parsed.kind === "malformed_token") {
      return "";
    }
    return stripControlChars(raw);
  }
  if (parsed.kind === "dual_purpose_token") {
    const resolved = resolveScannedPayload(raw, { items, approvedBaseUrl, routePrefix, allowLocalhost });
    return resolved.status === "resolved" && resolved.sku ? resolved.sku : parsed.token;
  }
  return parsed.sku;
}
