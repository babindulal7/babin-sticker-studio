// Independent decoders for the codes printed on labels, used by tests to check that what we draw
// really scans back to the SKU. No libraries: QR (versions 1 to 10, all error levels) and Code 128.
// Inputs are expected to be clean (drawn by the app, not photographed), so QR error correction is
// not applied; instead the Reed-Solomon check is computed and a damaged code is reported as an error.

// ---------------------------------------------------------------------------------------------
// QR code
// ---------------------------------------------------------------------------------------------

// Error level as stored in the format bits.
const EC_TO_BITS = { L: 1, M: 0, Q: 3, H: 2 };

// Reed-Solomon block layout for versions 1-10: [EC codewords per block, [blocks, data codewords], ...]
const RS_BLOCKS = {
  L: [
    null,
    [7, [1, 19]],
    [10, [1, 34]],
    [15, [1, 55]],
    [20, [1, 80]],
    [26, [1, 108]],
    [18, [2, 68]],
    [20, [2, 78]],
    [24, [2, 97]],
    [30, [2, 116]],
    [18, [2, 68], [2, 69]],
  ],
  M: [
    null,
    [10, [1, 16]],
    [16, [1, 28]],
    [26, [1, 44]],
    [18, [2, 32]],
    [24, [2, 43]],
    [16, [4, 27]],
    [18, [4, 31]],
    [22, [2, 38], [2, 39]],
    [22, [3, 36], [2, 37]],
    [26, [4, 43], [1, 44]],
  ],
  Q: [
    null,
    [13, [1, 13]],
    [22, [1, 22]],
    [18, [2, 17]],
    [26, [2, 24]],
    [18, [2, 15], [2, 16]],
    [24, [4, 19]],
    [18, [2, 14], [4, 15]],
    [22, [4, 18], [2, 19]],
    [20, [4, 16], [4, 17]],
    [24, [6, 19], [2, 20]],
  ],
  H: [
    null,
    [17, [1, 9]],
    [28, [1, 16]],
    [22, [2, 13]],
    [16, [4, 9]],
    [22, [2, 11], [2, 12]],
    [28, [4, 15]],
    [26, [4, 13], [1, 14]],
    [26, [4, 14], [2, 15]],
    [24, [4, 12], [4, 13]],
    [28, [6, 15], [2, 16]],
  ],
};

// Alignment pattern centre rows/columns for versions 1-10.
const ALIGNMENT = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const MAX_VERSION = 10;

/** 15-bit format word for an error level and mask, as printed (BCH code, then XOR 0x5412). */
export function qrFormatBits(ecLevel, mask) {
  const data = (EC_TO_BITS[ecLevel] << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
  return ((data << 10) | rem) ^ 0x5412;
}

const VALID_FORMATS = [];
for (const ec of ["L", "M", "Q", "H"])
  for (let m = 0; m < 8; m++) VALID_FORMATS.push({ ecLevel: ec, mask: m, bits: qrFormatBits(ec, m) });

function popcount(n) {
  let c = 0;
  while (n) {
    c += n & 1;
    n >>>= 1;
  }
  return c;
}

/** Nearest valid format word to the bits read. Returns { ecLevel, mask, distance }. */
export function qrNearestFormat(bits) {
  let best = null;
  for (const f of VALID_FORMATS) {
    const d = popcount((f.bits ^ bits) & 0x7fff);
    if (!best || d < best.distance) best = { ecLevel: f.ecLevel, mask: f.mask, distance: d };
  }
  return best;
}

/** True when the mask pattern turns the module at (row, col) over. */
export function qrMaskBit(mask, row, col) {
  const i = row,
    j = col;
  switch (mask) {
    case 0:
      return (i + j) % 2 === 0;
    case 1:
      return i % 2 === 0;
    case 2:
      return j % 3 === 0;
    case 3:
      return (i + j) % 3 === 0;
    case 4:
      return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
    case 5:
      return ((i * j) % 2) + ((i * j) % 3) === 0;
    case 6:
      return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
    case 7:
      return (((i + j) % 2) + ((i * j) % 3)) % 2 === 0;
    default:
      throw new Error(`Unknown QR mask ${mask}`);
  }
}

/** Both copies of the format bits, MSB first (bit 14 first), as found in the matrix. */
export function qrReadFormatBits(m) {
  const size = m.length;
  let a = 0;
  // Copy 1, around the top-left finder: row 8 cols 0-5,7,8 then col 8 rows 7,5..0.
  for (let c = 0; c <= 8; c++) if (c !== 6) a = (a << 1) | (m[8][c] ? 1 : 0);
  for (let r = 7; r >= 0; r--) if (r !== 6) a = (a << 1) | (m[r][8] ? 1 : 0);
  let b = 0;
  // Copy 2: col 8 bottom rows (bits 14..8), then row 8 right cols (bits 7..0).
  for (let r = size - 1; r >= size - 7; r--) b = (b << 1) | (m[r][8] ? 1 : 0);
  for (let c = size - 8; c < size; c++) b = (b << 1) | (m[8][c] ? 1 : 0);
  return [a, b];
}

/** Map of modules that belong to fixed patterns (not data) for a version. */
export function qrFunctionMask(version) {
  const size = 17 + 4 * version;
  const f = Array.from({ length: size }, () => new Array(size).fill(false));
  const fill = (r0, c0, h, w) => {
    for (let r = r0; r < r0 + h; r++)
      for (let c = c0; c < c0 + w; c++) if (r >= 0 && c >= 0 && r < size && c < size) f[r][c] = true;
  };
  // Finders with separators and format areas, plus the dark module (inside the bottom-left block).
  fill(0, 0, 9, 9);
  fill(0, size - 8, 9, 8);
  fill(size - 8, 0, 8, 9);
  // Timing lines.
  fill(6, 0, 1, size);
  fill(0, 6, size, 1);
  // Alignment patterns, except where they would sit on a finder.
  const pos = ALIGNMENT[version];
  for (const r of pos) {
    for (const c of pos) {
      if ((r === 6 && c === 6) || (r === 6 && c === pos[pos.length - 1]) || (r === pos[pos.length - 1] && c === 6))
        continue;
      fill(r - 2, c - 2, 5, 5);
    }
  }
  // Version information, versions 7 and up.
  if (version >= 7) {
    fill(0, size - 11, 6, 3);
    fill(size - 11, 0, 3, 6);
  }
  return f;
}

// GF(256) arithmetic for the Reed-Solomon check.
const GF_EXP = new Array(512);
const GF_LOG = new Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();
const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

/** True when a block (data then EC codewords) has all-zero syndromes, i.e. no errors. */
export function rsBlockIsClean(codewords, ecCount) {
  for (let i = 0; i < ecCount; i++) {
    const alpha = GF_EXP[i];
    let s = 0;
    for (const cw of codewords) s = gfMul(s, alpha) ^ cw;
    if (s !== 0) return false;
  }
  return true;
}

function charCountBits(mode, version) {
  const small = version <= 9;
  if (mode === 1) return small ? 10 : 12;
  if (mode === 2) return small ? 9 : 11;
  if (mode === 4) return small ? 8 : 16;
  if (mode === 8) return small ? 8 : 10;
  throw new Error(`Unsupported QR mode ${mode}`);
}

const ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

function utf8Decode(bytes) {
  if (typeof TextDecoder !== "undefined")
    return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
  return String.fromCharCode(...bytes);
}

/**
 * Reads the segments in a QR data codeword stream. Supports numeric, alphanumeric and byte modes.
 * Returns { text, segments: [{ mode, text }] }.
 */
export function qrParseData(dataCodewords, version) {
  let pos = 0;
  const total = dataCodewords.length * 8;
  const read = (n) => {
    if (pos + n > total) throw new Error("QR data ran out before the segment ended");
    let v = 0;
    for (let i = 0; i < n; i++, pos++) v = (v << 1) | ((dataCodewords[pos >> 3] >> (7 - (pos & 7))) & 1);
    return v;
  };
  const segments = [];
  while (total - pos >= 4) {
    const mode = read(4);
    if (mode === 0) break;
    if (mode === 7) {
      // ECI: only the plain one-byte form is read; the text is still decoded as UTF-8.
      read(8);
      continue;
    }
    if (mode !== 1 && mode !== 2 && mode !== 4) throw new Error(`Unsupported QR mode ${mode}`);
    const count = read(charCountBits(mode, version));
    let text = "";
    if (mode === 1) {
      let left = count;
      while (left >= 3) {
        const v = read(10);
        if (v > 999) throw new Error("Bad numeric group");
        text += String(v).padStart(3, "0");
        left -= 3;
      }
      if (left === 2) {
        const v = read(7);
        if (v > 99) throw new Error("Bad numeric group");
        text += String(v).padStart(2, "0");
      } else if (left === 1) {
        const v = read(4);
        if (v > 9) throw new Error("Bad numeric group");
        text += String(v);
      }
      segments.push({ mode: "numeric", text });
    } else if (mode === 2) {
      let left = count;
      while (left >= 2) {
        const v = read(11);
        if (v >= 45 * 45) throw new Error("Bad alphanumeric pair");
        text += ALNUM[Math.floor(v / 45)] + ALNUM[v % 45];
        left -= 2;
      }
      if (left === 1) {
        const v = read(6);
        if (v >= 45) throw new Error("Bad alphanumeric character");
        text += ALNUM[v];
      }
      segments.push({ mode: "alphanumeric", text });
    } else {
      const bytes = [];
      for (let i = 0; i < count; i++) bytes.push(read(8));
      text = utf8Decode(bytes);
      segments.push({ mode: "byte", text, bytes });
    }
  }
  return { text: segments.map((s) => s.text).join(""), segments };
}

/**
 * Decodes a QR module matrix (rows of booleans, true = dark, no quiet zone) to its text.
 * Throws when the matrix is not a readable QR code of version 1-10.
 * Returns { text, version, ecLevel, mask, segments, formatDistance }.
 */
export function decodeQrMatrix(matrix) {
  const m = matrix.map((row) => row.map(Boolean));
  const size = m.length;
  if (!size || m.some((row) => row.length !== size)) throw new Error("QR matrix must be square");
  const version = (size - 17) / 4;
  if (!Number.isInteger(version) || version < 1) throw new Error(`Not a QR size: ${size}`);
  if (version > MAX_VERSION) throw new Error(`QR version ${version} is above the supported 1-${MAX_VERSION}`);
  checkFinders(m);

  const [fa, fb] = qrReadFormatBits(m);
  const na = qrNearestFormat(fa);
  const nb = qrNearestFormat(fb);
  const fmt = na.distance <= nb.distance ? na : nb;
  if (fmt.distance > 3) throw new Error("QR format information unreadable");

  const fn = qrFunctionMask(version);
  // Zigzag read: column pairs from the right, skipping the vertical timing column.
  const bits = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < size; k++) {
      const r = upward ? size - 1 - k : k;
      for (const c of [right, right - 1]) {
        if (fn[r][c]) continue;
        bits.push(m[r][c] !== qrMaskBit(fmt.mask, r, c) ? 1 : 0);
      }
    }
    upward = !upward;
  }

  const layout = RS_BLOCKS[fmt.ecLevel][version];
  const ecPerBlock = layout[0];
  const blocks = [];
  for (const [n, dataLen] of layout.slice(1)) for (let i = 0; i < n; i++) blocks.push({ dataLen, data: [], ec: [] });
  const totalCw = blocks.reduce((s, b) => s + b.dataLen + ecPerBlock, 0);
  if (bits.length < totalCw * 8) throw new Error("QR has fewer data modules than expected");
  const cws = [];
  for (let i = 0; i < totalCw; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
    cws.push(v);
  }
  // De-interleave: data codewords round-robin across blocks, then EC codewords the same way.
  let p = 0;
  const maxData = Math.max(...blocks.map((b) => b.dataLen));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.dataLen) b.data.push(cws[p++]);
  for (let i = 0; i < ecPerBlock; i++) for (const b of blocks) b.ec.push(cws[p++]);
  blocks.forEach((b, i) => {
    if (!rsBlockIsClean([...b.data, ...b.ec], ecPerBlock)) throw new Error(`QR block ${i + 1} fails its error check`);
  });

  const data = blocks.flatMap((b) => b.data);
  const parsed = qrParseData(data, version);
  return {
    text: parsed.text,
    segments: parsed.segments,
    version,
    ecLevel: fmt.ecLevel,
    mask: fmt.mask,
    formatDistance: fmt.distance,
  };
}

function checkFinders(m) {
  const size = m.length;
  const finderAt = (r0, c0) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        const dark = ring !== 2;
        if (m[r0 + r][c0 + c] !== dark) return false;
      }
    }
    return true;
  };
  if (!finderAt(0, 0) || !finderAt(0, size - 7) || !finderAt(size - 7, 0)) {
    throw new Error("QR finder patterns not found where expected");
  }
}

/** Module matrix from a `qrcode` package model (QRCode.create(...)). */
export function matrixFromQrModel(qr) {
  const mods = qr.modules;
  const size = mods.size;
  return Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => Boolean(mods.get(r, c))));
}

/**
 * Module matrix from the SVG markup QrCodeSvg renders: one `<path>` made of 1x1 squares
 * ("M{x},{y}h1v1h-1z") inside a viewBox that may include a margin. Background `<rect>`s and the
 * white box around the SVG are ignored. The margin is cropped using the finder corners.
 */
export function matrixFromQrSvg(markup) {
  const svg = String(markup);
  const vb = svg.match(/viewBox="\s*([\d.-]+)[\s,]+([\d.-]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/);
  if (!vb) throw new Error("QR SVG has no viewBox");
  const total = Math.round(Number(vb[3]));
  const grid = Array.from({ length: total }, () => new Array(total).fill(false));
  const paths = [...svg.matchAll(/<path\b[^>]*\sd="([^"]*)"/g)].map((x) => x[1]);
  if (!paths.length) throw new Error("QR SVG has no path");
  let any = false;
  for (const d of paths) {
    for (const sq of d.matchAll(/M\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*h\s*1\s*v\s*1\s*h\s*-1\s*z/gi)) {
      const x = Math.round(Number(sq[1]));
      const y = Math.round(Number(sq[2]));
      if (y >= 0 && x >= 0 && y < total && x < total) {
        grid[y][x] = true;
        any = true;
      }
    }
  }
  if (!any) throw new Error("QR SVG path holds no modules");
  let minR = total,
    maxR = -1,
    minC = total,
    maxC = -1;
  for (let r = 0; r < total; r++) {
    for (let c = 0; c < total; c++) {
      if (!grid[r][c]) continue;
      minR = Math.min(minR, r);
      maxR = Math.max(maxR, r);
      minC = Math.min(minC, c);
      maxC = Math.max(maxC, c);
    }
  }
  const size = Math.max(maxR - minR, maxC - minC) + 1;
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => Boolean(grid[minR + r]?.[minC + c]))
  );
}

/** Margin (in modules) QrCodeSvg left around the code in its viewBox, from its markup. */
export function qrSvgMarginModules(markup) {
  const svg = String(markup);
  const vb = svg.match(/viewBox="\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)/);
  if (!vb) return null;
  const size = matrixFromQrSvg(svg).length;
  return (Math.round(Number(vb[1])) - size) / 2;
}

/** Convenience: decode QR text straight from QrCodeSvg markup. */
export function decodeQrSvg(markup) {
  return decodeQrMatrix(matrixFromQrSvg(markup));
}

// ---------------------------------------------------------------------------------------------
// Code 128
// ---------------------------------------------------------------------------------------------

// Bar/space widths (in modules) for symbol values 0-106. 103-105 are the start codes, 106 is stop.
export const CODE128_PATTERNS = [
  "212222",
  "222122",
  "222221",
  "121223",
  "121322",
  "131222",
  "122213",
  "122312",
  "132212",
  "221213",
  "221312",
  "231212",
  "112232",
  "122132",
  "122231",
  "113222",
  "123122",
  "123221",
  "223211",
  "221132",
  "221231",
  "213212",
  "223112",
  "312131",
  "311222",
  "321122",
  "321221",
  "312212",
  "322112",
  "322211",
  "212123",
  "212321",
  "232121",
  "111323",
  "131123",
  "131321",
  "112313",
  "132113",
  "132311",
  "211313",
  "231113",
  "231311",
  "112133",
  "112331",
  "132131",
  "113123",
  "113321",
  "133121",
  "313121",
  "211331",
  "231131",
  "213113",
  "213311",
  "213131",
  "311123",
  "311321",
  "331121",
  "312113",
  "312311",
  "332111",
  "314111",
  "221411",
  "431111",
  "111224",
  "111422",
  "121124",
  "121421",
  "141122",
  "141221",
  "112214",
  "112412",
  "122114",
  "122411",
  "142112",
  "142211",
  "241211",
  "221114",
  "413111",
  "241112",
  "134111",
  "111242",
  "121142",
  "121241",
  "114212",
  "124112",
  "124211",
  "411212",
  "421112",
  "421211",
  "212141",
  "214121",
  "412121",
  "111143",
  "111341",
  "131141",
  "114113",
  "114311",
  "411113",
  "411311",
  "113141",
  "114131",
  "311141",
  "411131",
  "211412",
  "211214",
  "211232",
  "2331112",
];
const PATTERN_TO_VALUE = new Map(CODE128_PATTERNS.map((p, i) => [p, i]));
const START_A = 103,
  START_B = 104,
  START_C = 105,
  STOP = 106;

/** Turns a bar/space string ("1101...") into run widths, dropping quiet-zone spaces at both ends. */
export function runsFromBinary(binary) {
  const s = String(binary).replace(/^0+|0+$/g, "");
  const runs = [];
  for (let i = 0; i < s.length;) {
    let j = i;
    while (j < s.length && s[j] === s[i]) j++;
    runs.push(j - i);
    i = j;
  }
  return runs;
}

/** Reads Code 128 symbol values from run widths (bar first). Throws on unknown patterns. */
export function code128ValuesFromRuns(runs) {
  const values = [];
  let i = 0;
  while (i < runs.length) {
    const remaining = runs.length - i;
    if (remaining === 7) {
      const key = runs.slice(i, i + 7).join("");
      if (key !== CODE128_PATTERNS[STOP]) throw new Error("Code 128 stop pattern not found");
      values.push(STOP);
      return values;
    }
    if (remaining < 6) break;
    const key = runs.slice(i, i + 6).join("");
    if (!PATTERN_TO_VALUE.has(key) || PATTERN_TO_VALUE.get(key) === STOP)
      throw new Error(`Unknown Code 128 pattern ${key} at element ${i}`);
    values.push(PATTERN_TO_VALUE.get(key));
    i += 6;
  }
  throw new Error("Code 128 stop pattern not found");
}

/**
 * Decodes Code 128 symbol values (start ... checksum, stop) to text, checking the checksum.
 * FNC codes are dropped from the text. Returns { text, start, checksumOk }.
 */
export function decodeCode128Values(values) {
  if (values.length < 3) throw new Error("Code 128 too short");
  const start = values[0];
  if (start < START_A || start > START_C) throw new Error("Code 128 start code not found");
  if (values[values.length - 1] !== STOP) throw new Error("Code 128 stop code not found");
  const body = values.slice(1, -2);
  const check = values[values.length - 2];
  let sum = start;
  body.forEach((v, i) => (sum += v * (i + 1)));
  if (sum % 103 !== check) throw new Error(`Code 128 checksum mismatch (expected ${sum % 103}, got ${check})`);

  let set = start === START_A ? "A" : start === START_B ? "B" : "C";
  let shift = false;
  let text = "";
  for (const v of body) {
    const cur = shift ? (set === "A" ? "B" : "A") : set;
    shift = false;
    if (v > 102) throw new Error("Unexpected start code inside Code 128");
    if (cur === "C") {
      if (v < 100) text += String(v).padStart(2, "0");
      else if (v === 100) set = "B";
      else if (v === 101) set = "A";
      // 102 = FNC1: no text
      continue;
    }
    if (v === 102 || v === 96 || v === 97) continue; // FNC1, FNC3, FNC2
    if (v === 98) {
      shift = true;
      continue;
    }
    if (v === 99) {
      set = "C";
      continue;
    }
    if (cur === "A") {
      if (v === 100) {
        set = "B";
        continue;
      }
      if (v === 101) continue; // FNC4 (extended ASCII) not used by labels
      text += String.fromCharCode(v < 64 ? v + 32 : v - 64);
    } else {
      if (v === 101) {
        set = "A";
        continue;
      }
      if (v === 100) continue; // FNC4
      text += String.fromCharCode(v + 32);
    }
  }
  return { text, start: start === START_A ? "A" : start === START_B ? "B" : "C", checksumOk: true };
}

/**
 * Decodes Code 128 from run widths in modules (bar, space, bar, ... starting with a bar).
 * Also tries the reverse direction, like a scanner reading the label upside down.
 */
export function decodeCode128Runs(runs) {
  const clean = runs.map((n) => Math.round(n)).filter((n) => n > 0);
  try {
    return decodeCode128Values(code128ValuesFromRuns(clean));
  } catch (err) {
    try {
      return decodeCode128Values(code128ValuesFromRuns([...clean].reverse()));
    } catch {
      throw err;
    }
  }
}

/** Decodes Code 128 from a module string of 1 (bar) and 0 (space), e.g. JsBarcode's encodings data. */
export function decodeCode128Binary(binary) {
  return decodeCode128Runs(runsFromBinary(binary));
}

const NO_INK = /^(none|transparent|#fff|#ffffff|white|rgba\([^)]*,\s*0\))$/i;

/**
 * Decodes Code 128 from JsBarcode's SVG markup: each bar is a `<rect x= width=>`. Rects with no ink
 * (transparent or white fill, as JsBarcode draws for the background) are skipped. Bars in the same
 * `<g>` share one offset, so only relative positions matter.
 */
export function decodeCode128Svg(markup) {
  const rects = [];
  for (const m of String(markup).matchAll(/<rect\b([^>]*)\/?>/g)) {
    const attrs = m[1];
    const num = (name) => {
      const a = attrs.match(new RegExp(`\\s${name}="([^"]*)"`));
      return a ? Number(a[1]) : NaN;
    };
    const fillAttr = attrs.match(/\sfill="([^"]*)"/)?.[1];
    const styleFill = attrs.match(/fill\s*:\s*([^;"]+)/)?.[1];
    const fill = (styleFill || fillAttr || "").trim();
    if (fill && NO_INK.test(fill)) continue;
    const x = Number.isFinite(num("x")) ? num("x") : 0;
    const w = num("width");
    if (!Number.isFinite(w) || w <= 0) continue;
    rects.push({ x, w });
  }
  if (!rects.length) throw new Error("No bars found in barcode SVG");
  rects.sort((a, b) => a.x - b.x);
  const unit = Math.min(...rects.map((r) => r.w));
  const runs = [];
  rects.forEach((r, i) => {
    if (i > 0) {
      const gap = r.x - (rects[i - 1].x + rects[i - 1].w);
      if (gap > unit * 0.25) runs.push(gap / unit);
      else runs[runs.length - 1] += r.w / unit; // touching rects are one bar
      if (gap <= unit * 0.25) return;
    }
    runs.push(r.w / unit);
  });
  return decodeCode128Runs(runs);
}
