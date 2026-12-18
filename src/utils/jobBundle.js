// ST-10: the print-ready PDF and the paired cut bundle for one job.
//
// A bundle is one zip file:
//   - the artwork PDF: print it at 100%; it is never cut from,
//   - one HP-GL .plt cut file per sheet (the cutter reads these),
//   - one SVG per sheet with the same cut lines (for checking on screen only),
//   - a README and a manifest: job id, revision, sheet sizes, every label placement, SKU counts,
//     the stock and cutter settings used, a geometry hash, and a SHA-256 for every file.
//
// Every cut file is made from the planned coordinates of its labels. verifyBundle() reads a bundle back
// and checks what its manifest promises: the file checksums, the PDF page sizes, the geometry hash, that
// each SVG and PLT cut path is the cut its label needs (point by point), and the SKU counts.
//
// The PDF itself is made by the desktop app (renderPrintPdf in printUtils.js); this module checks it.

import { TEMPLATES } from "../config/tokens.js";
import { parseCustomTemplate } from "./customTemplate.js";
import { parseFreeDesignTemplateId } from "./freeDesignPrintAdapter.js";
import {
  buildSheetCutSvg,
  buildSheetHpgl,
  checkCutBounds,
  cutterMmToPage,
  labelCutPath,
  labelRadiusMm,
  markCentres,
  resolveCutterProfile,
} from "./cutterUtils.js";

export const BUNDLE_SCHEMA = 1;
export const BUNDLE_KIND = "babin-job-bundle";
// Chromium CSS page sizing and MediaBox rounding can exceed 0.20 mm on A3.
// Observed 297.011 × 420.201 mm in CI (2026-12-10). A bounded 0.25 mm page-box
// allowance accommodates renderer quantization; label positions and cut paths keep their stricter tolerances.
export const PDF_MM_TOLERANCE = 0.25;
// SVG coordinates are written to 0.001 mm.
export const SVG_MM_TOLERANCE = 0.01;
// PLT coordinates are whole plotter units (1/40 mm by default), so rounding is at most about 0.02 mm.
export const PLT_MM_TOLERANCE = 0.05;

const PT_PER_MM = 72 / 25.4;
const EPS = 1e-6;
const DEFAULT_MODIFIED = new Date(Date.UTC(1980, 0, 1));
const enc = new TextEncoder();
const dec = new TextDecoder();

// ----- Checksums -----

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** CRC-32 of some bytes, as a zip file stores it. */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const K256 = Uint32Array.from([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);

const rotr = (x, n) => (x >>> n) | (x << (32 - n));

/**
 * SHA-256 of bytes (or of text, as UTF-8), as lowercase hex. Pure JavaScript, so it gives the same
 * answer in the desktop app, the browser and the tests, and runs synchronously.
 */
export function sha256Hex(data) {
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  const total = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(total);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  const bitLength = bytes.length * 8;
  view.setUint32(total - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(total - 4, bitLength >>> 0);
  const H = Uint32Array.from([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const W = new Uint32Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let t = 0; t < 16; t++) W[t] = view.getUint32(off + t * 4);
    for (let t = 16; t < 64; t++) {
      const x = W[t - 15];
      const y = W[t - 2];
      const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
      const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
      W[t] = W[t - 16] + s0 + W[t - 7] + s1;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K256[t] + W[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] += a;
    H[1] += b;
    H[2] += c;
    H[3] += d;
    H[4] += e;
    H[5] += f;
    H[6] += g;
    H[7] += h;
  }
  return Array.from(H, (v) => v.toString(16).padStart(8, "0")).join("");
}

// ----- Zip files (stored, not compressed: the PDF is already compressed) -----

// DOS date and time for a zip entry, in UTC so the same bundle is the same bytes on any computer.
function dosStamp(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : DEFAULT_MODIFIED;
  const year = Math.max(1980, d.getUTCFullYear());
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
  const day = ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  return { time, day };
}

function concatBytes(list) {
  const total = list.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of list) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

/** A zip file of { name, data } entries (data is bytes or text), in the order given. */
export function buildZip(entries, { modified = DEFAULT_MODIFIED } = {}) {
  if (entries.length > 0xffff) throw new Error("Too many files for one zip file.");
  const { time, day } = dosStamp(modified);
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const entry of entries) {
    const name = enc.encode(entry.name);
    const data = typeof entry.data === "string" ? enc.encode(entry.data) : entry.data;
    const crc = crc32(data);
    const head = new Uint8Array(30 + name.length);
    const hv = new DataView(head.buffer);
    hv.setUint32(0, 0x04034b50, true);
    hv.setUint16(4, 20, true);
    hv.setUint16(6, 0x0800, true); // names are UTF-8
    hv.setUint16(8, 0, true); // stored
    hv.setUint16(10, time, true);
    hv.setUint16(12, day, true);
    hv.setUint32(14, crc, true);
    hv.setUint32(18, data.length, true);
    hv.setUint32(22, data.length, true);
    hv.setUint16(26, name.length, true);
    head.set(name, 30);
    parts.push(head, data);

    const dir = new Uint8Array(46 + name.length);
    const dv = new DataView(dir.buffer);
    dv.setUint32(0, 0x02014b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 20, true);
    dv.setUint16(8, 0x0800, true);
    dv.setUint16(10, 0, true);
    dv.setUint16(12, time, true);
    dv.setUint16(14, day, true);
    dv.setUint32(16, crc, true);
    dv.setUint32(20, data.length, true);
    dv.setUint32(24, data.length, true);
    dv.setUint16(28, name.length, true);
    dv.setUint32(42, offset, true);
    dir.set(name, 46);
    directory.push(dir);
    offset += head.length + data.length;
  }
  const directorySize = directory.reduce((n, d) => n + d.length, 0);
  if (offset + directorySize > 0xffffffff) throw new Error("The bundle is too large for one zip file.");
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, directorySize, true);
  ev.setUint32(16, offset, true);
  return concatBytes([...parts, ...directory, end]);
}

/** The entries of a zip file made by buildZip. Throws when the file is damaged or compressed. */
export function readZip(bytes) {
  if (!bytes || bytes.length < 22) throw new Error("The file is too short to be a zip file.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 0xffff; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("The file is not a zip file.");
  const count = view.getUint16(end + 10, true);
  let pos = view.getUint32(end + 16, true);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50)
      throw new Error("The zip file is damaged (its directory).");
    const method = view.getUint16(pos + 10, true);
    const crc = view.getUint32(pos + 16, true);
    const size = view.getUint32(pos + 24, true);
    const nameLength = view.getUint16(pos + 28, true);
    const extraLength = view.getUint16(pos + 30, true);
    const commentLength = view.getUint16(pos + 32, true);
    const at = view.getUint32(pos + 42, true);
    const name = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLength));
    if (method !== 0) throw new Error(`${name} is compressed, which this reader does not support.`);
    if (at + 30 > bytes.length || view.getUint32(at, true) !== 0x04034b50)
      throw new Error(`The zip file is damaged (${name}).`);
    const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
    const data = bytes.subarray(start, start + size);
    if (data.length !== size) throw new Error(`The zip file is cut short (${name}).`);
    if (crc32(data) !== crc) throw new Error(`The zip file is damaged: ${name} fails its checksum.`);
    entries.push({ name, data });
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

// ----- PDF pages -----

function roundTo(n, places) {
  return Math.round(n * 10 ** places) / 10 ** places || 0;
}

/**
 * The size in mm of every page of a PDF, read from the MediaBox of each page object. This reads the
 * uncompressed page objects that Chromium writes. Throws when the bytes are not a PDF, or a page has no size.
 */
export function pdfPageBoxes(bytes) {
  const text = new TextDecoder("latin1").decode(bytes);
  if (!text.startsWith("%PDF-")) throw new Error("The artwork is not a PDF file.");
  const pages = [];
  const objectRe = /\d+\s+\d+\s+obj\b([\s\S]*?)endobj/g;
  let m;
  while ((m = objectRe.exec(text)) !== null) {
    const body = m[1];
    if (!/\/Type\s*\/Page(?![A-Za-z])/.test(body)) continue;
    const box = body.match(/\/MediaBox\s*\[\s*([-+]?[\d.]+)\s+([-+]?[\d.]+)\s+([-+]?[\d.]+)\s+([-+]?[\d.]+)\s*\]/);
    if (!box) throw new Error("A page of the PDF has no size, so it cannot be checked.");
    const [x1, y1, x2, y2] = box.slice(1).map(Number);
    pages.push({
      widthMm: roundTo(Math.abs(x2 - x1) / PT_PER_MM, 3),
      heightMm: roundTo(Math.abs(y2 - y1) / PT_PER_MM, 3),
    });
  }
  if (!pages.length) throw new Error("The PDF has no pages.");
  return pages;
}

/** How many embedded font programs the PDF holds. Zero means its text is not embedded. */
export function countFontStreams(bytes) {
  const text = new TextDecoder("latin1").decode(bytes);
  return (text.match(/\/FontFile[23]?\b/g) || []).length;
}

/** Compares a PDF's pages with the planned sizes. An empty error list means they match. */
export function checkArtworkPages(pdfPages, plannedPages, tolerance = PDF_MM_TOLERANCE) {
  const errors = [];
  if (pdfPages.length !== plannedPages.length) {
    errors.push(`The PDF has ${pdfPages.length} pages but the job plans ${plannedPages.length}.`);
    return { ok: false, errors };
  }
  plannedPages.forEach((planned, i) => {
    const got = pdfPages[i];
    if (Math.abs(got.widthMm - planned.widthMm) > tolerance || Math.abs(got.heightMm - planned.heightMm) > tolerance) {
      errors.push(
        `Page ${i + 1} of the PDF is ${got.widthMm} x ${got.heightMm} mm but the job plans ${planned.widthMm} x ${planned.heightMm} mm.`
      );
    }
  });
  return { ok: errors.length === 0, errors };
}

// ----- Sheets and geometry -----

/**
 * The sheets of a job: index, page id, size in mm and the planned placements. A roll page is its label, or with
 * labels side by side (ST-R03) one row across the roll.
 */
export function planSheets(plan) {
  const roll = plan.paperSize === "Roll";
  return plan.pages.map((page, i) => ({
    index: i + 1,
    pageId: page.pageId,
    widthMm: roll ? (plan.lanes?.rowWidthMm ?? page.items[0].t.w) : plan.pageW,
    heightMm: roll ? page.items[0].t.h : plan.pageH,
    page,
    placements: plan.manifest.pages[i].placements,
  }));
}

/** The cutter settings that shape a cut file, resolved, so the manifest can reproduce the file. Throws when the profile is broken. */
export function cutterSettingsOf(corner = null, profile = null) {
  const p = resolveCutterProfile(profile);
  return {
    name: p.name ?? null,
    version: p.version ?? 1,
    corner: corner || p.corner || "bottom-right",
    unitsPerMm: p.unitsPerMm,
    scaleX: p.scaleX,
    scaleY: p.scaleY,
    offsetX: p.offsetX,
    offsetY: p.offsetY,
    overcutMm: p.overcutMm,
  };
}

/** The file-name stem for one bundle revision's artwork, README and manifest. */
export function bundleBase(jobId, revision) {
  return `babin-job-${jobId}-r${revision}`;
}

/** The file-name stem for one bundle revision's cut files; each sheet adds its page number and extension. */
export function cutBase(jobId, revision) {
  return `babin-cut-${jobId}-r${revision}`;
}

const cutPageOf = (page) => ({
  items: page.items.map((pl) => ({
    x: pl.x,
    y: pl.y,
    w: pl.w,
    h: pl.h,
    templateId: pl.t.id,
    labelH: pl.t.h,
  })),
});

/** The cut files for every sheet of a job, from the planned coordinates. bounds says whether each sheet is safe to cut. */
export function cutFilesFor(plan, { corner = null, profile = null, revision = 1 } = {}) {
  const base = cutBase(plan.jobId, revision);
  return planSheets(plan).map(({ index, pageId, widthMm, heightMm, page }) => {
    const cutPage = cutPageOf(page);
    const opts = { pageW: widthMm, pageH: heightMm, corner, profile };
    return {
      index,
      pageId,
      bounds: checkCutBounds(cutPage, opts),
      plt: { name: `${base}-p${index}.plt`, text: buildSheetHpgl(cutPage, opts) },
      svg: {
        name: `${base}-p${index}.svg`,
        text: buildSheetCutSvg(cutPage, {
          pageW: widthMm,
          pageH: heightMm,
          jobId: plan.jobId,
          pageId,
          profile,
        }),
      },
    };
  });
}

/** The part of a job's geometry that a bundle freezes: the job, its sheets and placements, the stock and the cutter. */
export function geometryManifestOf(plan, cutter = null) {
  return {
    jobId: plan.jobId,
    paperSize: plan.paperSize,
    profiles: { media: plan.manifest.media ?? null, cutter },
    pages: planSheets(plan).map((s) => ({
      pageId: s.pageId,
      widthMm: s.widthMm,
      heightMm: s.heightMm,
      placements: s.placements,
    })),
  };
}

/**
 * The geometry hash a bundle of this job would carry, computed without making the PDF. The job
 * history uses it to tell a new revision from a repeat of the same geometry.
 */
export function bundleGeometryHash(plan, { cutterOn = false, corner = null, profile = null } = {}) {
  const cutter = cutterOn && plan?.paperSize !== "Roll" ? cutterSettingsOf(corner, profile) : null;
  return geometryHashOf(geometryManifestOf(plan, cutter));
}

// The fields a geometry hash covers. The printer calibration is left out: it changes how a sheet is
// printed, not where its labels are.
function geometryBody(m) {
  return {
    jobId: m.jobId,
    paperSize: m.paperSize,
    profiles: { media: m.profiles?.media ?? null, cutter: m.profiles?.cutter ?? null },
    pages: m.pages.map((p) => ({
      pageId: p.pageId,
      widthMm: p.widthMm,
      heightMm: p.heightMm,
      placements: p.placements,
    })),
  };
}

/** SHA-256 of a job's geometry. The same geometry gives the same hash; any change to it gives a new one. */
export function geometryHashOf(manifestLike) {
  return sha256Hex(JSON.stringify(geometryBody(manifestLike)));
}

// ----- Reading cut files back -----

/**
 * The cut paths of an HP-GL cut file, as lists of cutter units. Only IN, PA, PU and PD are allowed:
 * a cut file that holds anything else is refused, as it could move the cutter in an unplanned way.
 */
export function parsePltPaths(text) {
  const paths = [];
  let current = null;
  for (const raw of String(text).split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^([A-Z]{2})([^;]*);$/.exec(line);
    if (!m) throw new Error(`A cut file line is not HP-GL: ${line.slice(0, 40)}`);
    const [, cmd, args] = m;
    if (cmd === "IN" || cmd === "PA") {
      if (args.trim()) throw new Error(`The cut file has a ${cmd} command with arguments.`);
      continue;
    }
    if (cmd !== "PU" && cmd !== "PD")
      throw new Error(`The cut file has the command ${cmd}, which a cut file may not hold.`);
    const nums = args.trim()
      ? args.split(",").map((v) => {
          if (!/^-?\d+$/.test(v.trim())) throw new Error(`A cut file coordinate is not a whole number: ${v}`);
          return Number(v);
        })
      : [];
    if (nums.length % 2) throw new Error("A cut file move has a coordinate missing.");
    if (cmd === "PU" && nums.length === 0) {
      current = null;
      continue;
    }
    for (let i = 0; i < nums.length; i += 2) {
      const pt = { X: nums[i], Y: nums[i + 1] };
      if (cmd === "PU") {
        current = [pt];
        paths.push(current);
      } else {
        if (!current) throw new Error("A cut file draws before it moves the pen.");
        current.push(pt);
      }
    }
  }
  return paths.filter((p) => p.length >= 2);
}

/** The cut paths of an SVG cut file, in page mm, in the order the labels were given. */
export function svgCutPaths(markup) {
  const group = /<g id="cut-lines"[\s\S]*?<\/g>/.exec(markup);
  if (!group) return [];
  const paths = [];
  const re = /<path d="([^"]+)"/g;
  let m;
  while ((m = re.exec(group[0])) !== null) {
    const nums = (m[1].match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    if (nums.length < 4 || nums.length % 2) throw new Error("An SVG cut path is not a run of points.");
    const pts = [];
    for (let i = 0; i < nums.length; i += 2) pts.push({ x: nums[i], y: nums[i + 1] });
    paths.push(pts);
  }
  return paths;
}

/**
 * The cut paths of one sheet's HP-GL file, in page mm: each cutter unit turned back through the
 * cutter's scale and origin shift, then through the origin mark and corner. Undoes toCutterUnits.
 */
export function pltCutPaths(text, page, cutter) {
  const { unitsPerMm, scaleX, scaleY, offsetX, offsetY, corner } = cutter;
  const origin = markCentres(page.widthMm, page.heightMm)[corner];
  if (!origin) throw new Error("The cutter corner in the manifest is not one the app knows.");
  return parsePltPaths(text).map((units) =>
    units.map(({ X, Y }) =>
      cutterMmToPage({ X: (X / unitsPerMm - offsetX) / scaleX, Y: (Y / unitsPerMm - offsetY) / scaleY }, origin, corner)
    )
  );
}

/** The cut path the plan gives one placed label, in page mm: the same points the cut files are made from. */
export function expectedCutPath(placement, overcutMm = 0) {
  const id = placement?.templateId;
  const template = TEMPLATES[id] || parseCustomTemplate(id) || parseFreeDesignTemplateId(id);
  if (!template) throw new Error(`Label ${placement?.sku ?? ""} has a size the app does not know.`);
  return labelCutPath(placement, labelRadiusMm(placement.templateId, template.h), overcutMm);
}

/** True when a decoded path has the expected points, in order, each within tol mm. */
function samePath(decoded, expected, tol) {
  if (!decoded || decoded.length !== expected.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (Math.abs(decoded[i].x - expected[i].x) > tol || Math.abs(decoded[i].y - expected[i].y) > tol) return false;
  }
  return true;
}

// ----- Building and verifying a bundle -----

function readmeText({ jobId, revision, artworkName, cut }) {
  const lines = [
    `Babin job bundle ${jobId}, revision ${revision}`,
    "",
    `${artworkName}: the print-ready artwork. Print it at 100% (actual size, no fit-to-page). Do not cut from it.`,
  ];
  if (cut) {
    lines.push("*.plt: HP-GL cut files, one per sheet. Send these to the vinyl cutter, one sheet at a time.");
    lines.push("*.svg: the same cut lines, for checking on screen. Not for the cutter.");
  } else {
    lines.push("No cut files: this job was made without cutter marks.");
  }
  lines.push(
    "*-manifest.json: job ID, revision, sheet sizes, every label placement, SKU counts, profile versions and file checksums.",
    ""
  );
  return lines.join("\n");
}

/**
 * Builds the bundle for a planned job. pdfBytes must be the PDF of this job's print document: it is
 * accepted only when its pages match the plan, and the finished zip is read back and verified before
 * it is returned. Returns { ok, errors, zip, zipName, manifest }.
 */
export function buildJobBundle({
  plan,
  revision = 1,
  pdfBytes,
  artworkPages = null,
  cutterOn = false,
  corner = null,
  profile = null,
  printer = null,
  createdAt = plan?.createdAt,
  allowPreviewProof = false,
} = {}) {
  const fail = (errors) => ({ ok: false, errors, zip: null, zipName: null, manifest: null });
  if (plan?.previewOnly && !allowPreviewProof)
    return fail(["Preview-only plans cannot be exported as a production job bundle."]);
  if (!plan?.ok) return fail(["The job has problems to fix before it can be exported."]);
  if (!/^[A-Za-z0-9-]{1,64}$/.test(String(plan.jobId || "")))
    return fail(["The job has no valid ID, so its files cannot be named."]);
  if (cutterOn && plan.paperSize === "Roll")
    return fail(["Cutter marks cannot go on the thermal roll. Export the roll job without the cutter."]);
  if (!(pdfBytes instanceof Uint8Array) || pdfBytes.length === 0) return fail(["The print-ready PDF is missing."]);

  const sheets = planSheets(plan);
  let pdfPages;
  try {
    pdfPages = pdfPageBoxes(pdfBytes);
  } catch (err) {
    return fail([err.message]);
  }
  const artwork = checkArtworkPages(pdfPages, sheets);
  if (!artwork.ok) return fail(artwork.errors);
  // The labels the artwork is printed from must be the planned labels, in place and in number.
  if (!Array.isArray(artworkPages))
    return fail(["The labels on the artwork were not read, so they cannot be checked against the plan."]);
  const labels = compareArtworkPages(artworkPages, sheets);
  if (!labels.ok) return fail(labels.errors.slice(0, 3));

  let cutter = null;
  let cuts = [];
  if (cutterOn) {
    try {
      cutter = cutterSettingsOf(corner, profile);
      cuts = cutFilesFor(plan, { corner: cutter.corner, profile, revision });
    } catch (err) {
      return fail([`The cut files could not be made: ${err.message}`]);
    }
    const bad = cuts.find((c) => !c.bounds.ok);
    if (bad) return fail([`Sheet ${bad.index}: ${bad.bounds.errors[0]}`]);
  }

  const base = bundleBase(plan.jobId, revision);
  const artworkName = `${base}-artwork.pdf`;
  const files = [{ name: artworkName, role: "artwork", data: pdfBytes }];
  for (const c of cuts) {
    files.push({ name: c.plt.name, role: "cut-plt", data: enc.encode(c.plt.text) });
    files.push({ name: c.svg.name, role: "cut-svg", data: enc.encode(c.svg.text) });
  }
  const readmeName = `${base}-README.txt`;
  files.push({
    name: readmeName,
    role: "readme",
    data: enc.encode(readmeText({ jobId: plan.jobId, revision, artworkName, cut: cuts.length > 0 })),
  });

  const cutByPage = new Map(cuts.map((c) => [c.pageId, c]));
  const manifest = {
    schema: BUNDLE_SCHEMA,
    kind: BUNDLE_KIND,
    jobId: plan.jobId,
    revision,
    createdAt,
    geometryHash: geometryHashOf(geometryManifestOf(plan, cutter)),
    paperSize: plan.paperSize,
    batch: { index: plan.batch + 1, of: plan.batches },
    profiles: {
      media: plan.manifest.media ?? null,
      cutter,
      printer: printer ? { name: printer.name ?? null, version: printer.version ?? null } : null,
    },
    counts: plan.manifest.counts,
    skus: plan.manifest.expected,
    ...(plan.manifest.styles ? { styles: plan.manifest.styles } : {}),
    artwork: {
      file: artworkName,
      tolerance: PDF_MM_TOLERANCE,
      pages: pdfPages,
      fontStreams: countFontStreams(pdfBytes),
      // Read from the rendered sheets before the export: every label's SKU, size and position matched the plan.
      labelsChecked: true,
      labelCount: sheets.reduce((n, s) => n + s.placements.length, 0),
      labelTolerance: ARTWORK_MM_TOLERANCE,
    },
    pages: sheets.map((s) => {
      const cut = cutByPage.get(s.pageId);
      return {
        pageId: s.pageId,
        index: s.index,
        widthMm: s.widthMm,
        heightMm: s.heightMm,
        placements: s.placements,
        cut: cut ? { plt: cut.plt.name, svg: cut.svg.name } : null,
      };
    }),
    files: files.map((f) => ({
      name: f.name,
      role: f.role,
      bytes: f.data.length,
      sha256: sha256Hex(f.data),
    })),
  };

  const manifestName = `${base}-manifest.json`;
  const zip = buildZip(
    [
      ...files.map((f) => ({ name: f.name, data: f.data })),
      { name: manifestName, data: enc.encode(`${JSON.stringify(manifest, null, 2)}\n`) },
    ],
    { modified: new Date(createdAt) }
  );
  const check = verifyBundle(zip);
  if (!check.ok) return fail(check.errors);
  return {
    ok: true,
    errors: [],
    zip,
    zipName: `babin-bundle-${plan.jobId}-r${revision}.zip`,
    manifest,
  };
}

/**
 * Reads a bundle back and checks it against its own manifest: every file's size and checksum, the
 * geometry hash, the PDF page sizes, every label's position on its sheet, each sheet's SVG and PLT
 * cut paths point by point against the cut its label needs, and the SKU counts.
 * Returns { ok, errors, manifest }.
 */
export function verifyBundle(zipBytes) {
  let entries;
  try {
    entries = readZip(zipBytes);
  } catch (err) {
    return { ok: false, errors: [err.message], manifest: null };
  }
  const byName = new Map(entries.map((e) => [e.name, e.data]));
  const manifestNames = entries.map((e) => e.name).filter((n) => n.endsWith("-manifest.json"));
  if (manifestNames.length !== 1)
    return { ok: false, errors: ["The bundle must hold exactly one manifest."], manifest: null };
  let manifest;
  try {
    manifest = JSON.parse(dec.decode(byName.get(manifestNames[0])));
  } catch {
    return { ok: false, errors: ["The manifest is not readable JSON."], manifest: null };
  }
  const errors = [];
  if (manifest?.schema !== BUNDLE_SCHEMA || manifest?.kind !== BUNDLE_KIND) {
    return {
      ok: false,
      errors: ["The manifest is not from this version of Babin job bundles."],
      manifest,
    };
  }
  const files = Array.isArray(manifest.files) ? manifest.files : [];
  const listed = new Set(files.map((f) => f.name));
  for (const e of entries) {
    if (e.name !== manifestNames[0] && !listed.has(e.name))
      errors.push(`${e.name} is in the bundle but not listed in its manifest.`);
  }
  for (const f of files) {
    const data = byName.get(f.name);
    if (!data) errors.push(`${f.name} is listed in the manifest but missing from the bundle.`);
    else if (data.length !== f.bytes) errors.push(`${f.name} is ${data.length} bytes; the manifest says ${f.bytes}.`);
    else if (sha256Hex(data) !== f.sha256) errors.push(`${f.name} does not match its checksum in the manifest.`);
  }

  try {
    if (geometryHashOf(manifest) !== manifest.geometryHash) {
      errors.push(
        "The geometry does not match the geometry hash in the manifest: the bundle was changed after export."
      );
    }
  } catch (err) {
    errors.push(`The manifest geometry could not be read: ${err.message}`);
  }

  const pages = Array.isArray(manifest.pages) ? manifest.pages : [];
  const artworkData = manifest.artwork ? byName.get(manifest.artwork.file) : null;
  if (!artworkData) {
    errors.push("The artwork PDF is missing from the bundle.");
  } else {
    try {
      errors.push(
        ...checkArtworkPages(
          pdfPageBoxes(artworkData),
          pages.map((p) => ({ widthMm: p.widthMm, heightMm: p.heightMm }))
        ).errors
      );
    } catch (err) {
      errors.push(err.message);
    }
  }

  const cutter = manifest.profiles?.cutter ?? null;
  for (const page of pages) {
    const placements = Array.isArray(page.placements) ? page.placements : [];
    for (const p of placements) {
      if (p.x < -EPS || p.y < -EPS || p.x + p.w > page.widthMm + EPS || p.y + p.h > page.heightMm + EPS) {
        errors.push(`${page.pageId}: label ${p.sku} is placed off its sheet.`);
      }
    }
    if (!page.cut) continue;
    const svgData = byName.get(page.cut.svg);
    const pltData = byName.get(page.cut.plt);
    if (!svgData || !pltData) {
      errors.push(`${page.pageId}: its cut files are missing from the bundle.`);
      continue;
    }
    const svgText = dec.decode(svgData);
    if (!svgText.includes(`data-job-id="${manifest.jobId}"`) || !svgText.includes(`data-page-id="${page.pageId}"`)) {
      errors.push(`${page.pageId}: the SVG cut file is not marked with this job and sheet.`);
    }
    try {
      const svgPaths = svgCutPaths(svgText);
      if (svgPaths.length !== placements.length) {
        errors.push(`${page.pageId}: ${svgPaths.length} SVG cut paths for ${placements.length} labels.`);
      } else {
        const usedSvg = new Array(svgPaths.length).fill(false);
        for (const p of placements) {
          const expected = expectedCutPath(p, 0);
          const k = svgPaths.findIndex((d, n) => !usedSvg[n] && samePath(d, expected, SVG_MM_TOLERANCE));
          if (k < 0) errors.push(`${page.pageId}: no SVG cut path follows label ${p.sku} at (${p.x}, ${p.y}).`);
          else usedSvg[k] = true;
        }
      }
    } catch (err) {
      errors.push(`${page.pageId}: ${err.message}`);
    }

    if (!cutter) {
      errors.push(`${page.pageId}: the sheet has cut files but the manifest has no cutter settings.`);
      continue;
    }
    try {
      const paths = pltCutPaths(dec.decode(pltData), page, cutter);
      if (paths.length !== placements.length)
        errors.push(`${page.pageId}: ${paths.length} PLT cut paths for ${placements.length} labels.`);
      const used = new Array(paths.length).fill(false);
      for (const p of placements) {
        const expected = expectedCutPath(p, cutter.overcutMm);
        const i = paths.findIndex((d, k) => !used[k] && samePath(d, expected, PLT_MM_TOLERANCE));
        if (i < 0) errors.push(`${page.pageId}: no PLT cut path follows label ${p.sku} at (${p.x}, ${p.y}).`);
        else used[i] = true;
      }
    } catch (err) {
      errors.push(`${page.pageId}: ${err.message}`);
    }
  }

  const expected = new Map((manifest.skus || []).map((s) => [JSON.stringify([s.sku, s.templateId]), s.count]));
  const placed = new Map();
  let placedTotal = 0;
  for (const page of pages) {
    for (const p of page.placements || []) {
      placedTotal += 1;
      const k = JSON.stringify([p.sku, p.templateId]);
      placed.set(k, (placed.get(k) || 0) + 1);
    }
  }
  if (placedTotal !== manifest.counts?.placed) {
    errors.push(`The manifest says ${manifest.counts?.placed} labels are placed; its pages hold ${placedTotal}.`);
  }
  for (const k of new Set([...expected.keys(), ...placed.keys()])) {
    const want = expected.get(k) || 0;
    const have = placed.get(k) || 0;
    if (want !== have) errors.push(`${JSON.parse(k)[0]}: the SKU list says ${want} but ${have} labels are placed.`);
  }
  return { ok: errors.length === 0, errors, manifest };
}

// ----- Checking the artwork's labels against the plan -----

// The preview and the print draw placed labels at this many CSS px per mm (see PlacedSticker).
export const ARTWORK_PX_PER_MM = 3.7795;
// Browsers write CSS lengths to six significant figures, so a position can be out by a few millionths of a mm.
export const ARTWORK_MM_TOLERANCE = 0.01;

const pxValue = (v) => {
  const n = parseFloat(String(v ?? "").replace(/px$/, ""));
  return Number.isFinite(n) ? n : NaN;
};

/**
 * Reads the labels the artwork prints from, sheet by sheet, from the rendered print markup: each placed
 * label carries its SKU and label size, and its position in CSS px, which becomes mm here.
 * sheetEls: the sheet elements in page order (a .page-sheet, a .roll-label holding one label, or a .roll-label row of
 * labels side by side, read like a sheet).
 * bleedMm: the bleed the labels were drawn with (their background starts this far before the footprint).
 * Returns one array of { sku, templateId, x, y, w, h } per page. A roll page's label fills the page, so
 * its position and size are null: only its SKU and size are read.
 */
export function readArtworkPages(sheetEls, { k = ARTWORK_PX_PER_MM, bleedMm = 0 } = {}) {
  return Array.from(sheetEls || [], (sheet) => {
    const sku = sheet.getAttribute("data-sku");
    if (sku != null)
      return [
        {
          sku,
          templateId: sheet.getAttribute("data-template-id"),
          x: null,
          y: null,
          w: null,
          h: null,
        },
      ];
    return Array.from(sheet.querySelectorAll("[data-sku]"), (el) => ({
      sku: el.getAttribute("data-sku"),
      templateId: el.getAttribute("data-template-id"),
      x: pxValue(el.style.left) / k + bleedMm,
      y: pxValue(el.style.top) / k + bleedMm,
      w: pxValue(el.style.width) / k - 2 * bleedMm,
      h: pxValue(el.style.height) / k - 2 * bleedMm,
    }));
  });
}

const mm = (v) => (Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : "unknown");

/**
 * Compares the labels read from the artwork with the planned placements, page by page and label by label:
 * the SKU and label size must match, and each position and footprint must be within the tolerance.
 * Labels are compared in order, which is the order the preview and the planner both use.
 * Returns { ok, errors }. A position that cannot be read counts as a mismatch.
 */
export function compareArtworkPages(artworkPages, plannedPages, tol = ARTWORK_MM_TOLERANCE) {
  const errors = [];
  if (artworkPages.length !== plannedPages.length) {
    errors.push(`The artwork has ${artworkPages.length} pages but the plan has ${plannedPages.length}.`);
    return { ok: false, errors };
  }
  plannedPages.forEach((page, i) => {
    const got = artworkPages[i];
    const want = page.placements;
    if (got.length !== want.length) {
      errors.push(`Page ${i + 1}: the artwork has ${got.length} labels but the plan has ${want.length}.`);
      return;
    }
    want.forEach((p, n) => {
      const a = got[n];
      const where = `Page ${i + 1}, label ${n + 1} (${p.sku})`;
      if (a.sku !== p.sku) {
        errors.push(`${where}: the artwork shows ${a.sku}.`);
        return;
      }
      if (a.templateId !== p.templateId) {
        errors.push(`${where}: the artwork uses label size ${a.templateId}; the plan uses ${p.templateId}.`);
        return;
      }
      if (a.w == null) return; // a roll page: its label fills the page
      const off = [a.x - p.x, a.y - p.y, a.w - p.w, a.h - p.h].some((d) => !(Math.abs(d) <= tol));
      if (off) {
        errors.push(
          `${where}: the artwork has it at (${mm(a.x)}, ${mm(a.y)}) mm, ${mm(a.w)} x ${mm(a.h)} mm; the plan has (${p.x}, ${p.y}) mm, ${p.w} x ${p.h} mm.`
        );
      }
    });
  });
  return { ok: errors.length === 0, errors };
}

/** Saves bytes as a file download. */
export function downloadBytesFile(filename, bytes, mime = "application/octet-stream") {
  if (typeof document === "undefined") return false;
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
