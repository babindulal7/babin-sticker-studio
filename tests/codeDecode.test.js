import { describe, it, expect } from "vitest";
import {
  CODE128_PATTERNS,
  decodeCode128Values,
  decodeCode128Runs,
  decodeCode128Binary,
  decodeCode128Svg,
  runsFromBinary,
  qrFormatBits,
  qrNearestFormat,
  qrMaskBit,
  qrFunctionMask,
  qrParseData,
  qrReadFormatBits,
  decodeQrMatrix,
  matrixFromQrSvg,
  qrSvgMarginModules,
  decodeQrSvg,
  rsBlockIsClean,
} from "../src/utils/codeDecode.js";

// ---------------------------------------------------------------------------------------------
// Code 128: a small table-driven encoder written here, so the decoder is checked against symbols
// built straight from the pattern table, plus fixtures made by a separate encoder (reportlab).
// ---------------------------------------------------------------------------------------------

function binaryFromValues(values) {
  let out = "";
  for (const v of values) {
    const widths = CODE128_PATTERNS[v];
    for (let i = 0; i < widths.length; i++) out += (i % 2 === 0 ? "1" : "0").repeat(Number(widths[i]));
  }
  return out;
}

function withChecksum(start, body) {
  let sum = start;
  body.forEach((v, i) => (sum += v * (i + 1)));
  return [start, ...body, sum % 103, 106];
}

// Code set B for every character.
function encodeB(text) {
  return withChecksum(
    104,
    [...text].map((ch) => ch.charCodeAt(0) - 32)
  );
}

// Fixtures from reportlab's Code 128 encoder (it picks its own code sets, including C).
const REPORTLAB = {
  "CAM-FX3-01":
    "1101001000010001000110101000110001011101100010011011100100011000101110001011011001011100100110111001001110110010011100110111011001001100011101011",
  BR0123: "110100100001000101100011000101110101110111101100110110011101101110101100010001100011101011",
  KIT_001:
    "1101001000010110001110110001000101101110001010100110000100111011001001110110010011100110100010011001100011101011",
  123456: "11010011100101100111001000101100011100010110100011011101100011101011",
  "A7S3-01":
    "1101001000010100011000111011011101101110100011001011100100110111001001110110010011100110100001100101100011101011",
};

describe("Code 128 pattern table", () => {
  it("has 107 distinct patterns of 11 modules (stop: 13)", () => {
    expect(CODE128_PATTERNS).toHaveLength(107);
    expect(new Set(CODE128_PATTERNS).size).toBe(107);
    CODE128_PATTERNS.forEach((p, i) => {
      const sum = [...p].reduce((a, b) => a + Number(b), 0);
      expect(sum).toBe(i === 106 ? 13 : 11);
    });
  });
});

describe("Code 128 decoding", () => {
  const skus = [
    "CAM-FX3-01",
    "LNS-SIG-2470-01",
    "CAB-DTAP-USBC-02",
    "KIT_001",
    "A7S3-01",
    "BR0123",
    "lns-sig_2470 x/01",
  ];

  it("decodes code set B symbols built from the pattern table", () => {
    for (const sku of skus) {
      expect(decodeCode128Binary(binaryFromValues(encodeB(sku))).text).toBe(sku);
    }
  });

  it("decodes code set C (digit pairs) and switches between sets", () => {
    // Start C "12" "34", switch to B, "A", switch to C, "56", switch to A, "-"
    const values = withChecksum(105, [12, 34, 100, 33, 99, 56, 101, 13]);
    expect(decodeCode128Values(values).text).toBe("1234A56-");
    expect(decodeCode128Values(values).start).toBe("C");
  });

  it("decodes code set A, including control characters and a shift to B", () => {
    // "AB", TAB (A 73), SHIFT, "a" (B 65), "C"
    const values = withChecksum(103, [33, 34, 73, 98, 65, 35]);
    expect(decodeCode128Values(values).text).toBe("AB\taC");
  });

  it("decodes reportlab-made symbols", () => {
    for (const [text, bin] of Object.entries(REPORTLAB)) expect(decodeCode128Binary(bin).text).toBe(text);
  });

  it("ignores quiet-zone spaces and reads a symbol scanned backwards", () => {
    const bin = binaryFromValues(encodeB("CAM-FX3-01"));
    expect(decodeCode128Binary("0000000000" + bin + "0000000000").text).toBe("CAM-FX3-01");
    expect(decodeCode128Runs(runsFromBinary(bin).reverse()).text).toBe("CAM-FX3-01");
  });

  it("rejects a wrong checksum and an unknown pattern", () => {
    const values = encodeB("KIT_001");
    values[values.length - 2] = (values[values.length - 2] + 1) % 103;
    expect(() => decodeCode128Values(values)).toThrow("checksum");
    expect(() => decodeCode128Runs([2, 1, 1, 2, 1, 4, 1, 1, 1, 1, 1, 1, 2, 3, 3, 1, 1, 1, 2])).toThrow();
  });

  it("decodes JsBarcode-style SVG rects (bars merged, transparent background skipped)", () => {
    const bin = binaryFromValues(encodeB("CAB-DTAP-USBC-02"));
    const unit = 1.2;
    const rects = [];
    for (let i = 0; i < bin.length;) {
      let j = i;
      while (j < bin.length && bin[j] === bin[i]) j++;
      if (bin[i] === "1")
        rects.push(
          `<rect x="${(i * unit).toFixed(2)}" y="0" width="${((j - i) * unit).toFixed(2)}" height="24"></rect>`
        );
      i = j;
    }
    const svg = `<svg width="${bin.length * unit}px" height="24px"><rect x="0" y="0" width="${bin.length * unit}" height="24" style="fill:transparent;"></rect><g transform="translate(0, 0)" style="fill:#000000;">${rects.join("")}</g></svg>`;
    expect(decodeCode128Svg(svg).text).toBe("CAB-DTAP-USBC-02");
  });
});

// ---------------------------------------------------------------------------------------------
// QR
// ---------------------------------------------------------------------------------------------

// Matrices made by a separate QR encoder (Kazuhiko Arase's, as vendored in qrcode-terminal),
// byte mode, fixed version / error level / mask. Each row is hex; the low <size> bits are the modules.
const QR_FIXTURES = [
  {
    text: "CAM-FX3-01",
    version: 1,
    ecLevel: "M",
    mask: 3,
    size: 21,
    rows: [
      "1fdd7f",
      "105041",
      "174f5d",
      "175b5d",
      "174c5d",
      "104441",
      "1fd57f",
      "001000",
      "16e04b",
      "1839f4",
      "0475c3",
      "1b25a9",
      "1842e4",
      "001475",
      "1fd098",
      "105325",
      "17469c",
      "175cbe",
      "175e8c",
      "104351",
      "1fd7b0",
    ],
  },
  {
    text: "KIT_001",
    version: 2,
    ecLevel: "Q",
    mask: 5,
    size: 25,
    rows: [
      "1fd037f",
      "105ed41",
      "1749a5d",
      "174b15d",
      "174135d",
      "104c241",
      "1fd557f",
      "000e700",
      "087c183",
      "1b179df",
      "0accfab",
      "112b80b",
      "0c6eb36",
      "1c2217d",
      "1279457",
      "160eee6",
      "12cfdf4",
      "001bb11",
      "1fdbf5d",
      "104d912",
      "17483f7",
      "1746355",
      "1749ac9",
      "1051ca1",
      "1fc78b1",
    ],
  },
  {
    text: "LNS-SIG-2470-01",
    version: 7,
    ecLevel: "L",
    mask: 6,
    size: 45,
    rows: [
      "1fd8c7d2d17f",
      "1045d99ff241",
      "174402f5625d",
      "17485bd1eb5d",
      "1748ddf8cf5d",
      "104501117041",
      "1fd55555557f",
      "001c711eb200",
      "1b419bf31541",
      "0816d5978664",
      "01ce8dcee285",
      "110957a1241f",
      "02d61ec4b547",
      "0c83ccdd91db",
      "0c7256a0670d",
      "01231e89796c",
      "0d69ac815d66",
      "16af275ceb12",
      "077ae17c7d99",
      "0d2f73327d2a",
      "0ffbb9ffd9f5",
      "151ae51b4917",
      "015d71566951",
      "011aa9130516",
      "0bf7d1f787ff",
      "0712479ea287",
      "136857f3575c",
      "138a1dd5b455",
      "10578d9d9196",
      "0e9415f02498",
      "155e1d34f4e4",
      "05968c605d0e",
      "1acf740ce8b5",
      "13bd6c6879e9",
      "016973755b7b",
      "0f0fab0fcba3",
      "1351f1fb4bfc",
      "001d75126f1d",
      "1fc7ab5bdd5a",
      "104de1179517",
      "175741fea3f9",
      "175c9ea3172c",
      "174e1fc7c4f7",
      "105a8d3c90e7",
      "1fdd5650264c",
    ],
  },
];

const matrixOf = (f) =>
  f.rows.map((h) =>
    [
      ...BigInt("0x" + h)
        .toString(2)
        .padStart(f.size, "0")
        .slice(-f.size),
    ].map((b) => b === "1")
  );

function bitsToCodewords(bits, total) {
  const all = (bits + "0000").slice(0, total * 8).padEnd(total * 8, "0");
  return Array.from({ length: total }, (_, i) => parseInt(all.slice(i * 8, i * 8 + 8), 2));
}
const bin = (n, w) => n.toString(2).padStart(w, "0");

describe("QR format information", () => {
  it("matches the published format words", () => {
    expect(qrFormatBits("M", 0)).toBe(0b101010000010010);
    expect(qrFormatBits("L", 0)).toBe(0b111011111000100);
    expect(qrFormatBits("Q", 0)).toBe(0b011010101011111);
    expect(qrFormatBits("H", 0)).toBe(0b001011010001001);
  });

  it("recovers the error level and mask from a word with up to 3 wrong bits", () => {
    for (const ec of ["L", "M", "Q", "H"]) {
      for (let mask = 0; mask < 8; mask++) {
        const damaged = qrFormatBits(ec, mask) ^ 0b100000010000001;
        const got = qrNearestFormat(damaged);
        expect([got.ecLevel, got.mask, got.distance]).toEqual([ec, mask, 3]);
      }
    }
  });

  it("reads both copies of the format bits from a matrix", () => {
    const f = QR_FIXTURES[0];
    const [a, b] = qrReadFormatBits(matrixOf(f));
    expect(a).toBe(qrFormatBits(f.ecLevel, f.mask));
    expect(b).toBe(qrFormatBits(f.ecLevel, f.mask));
  });
});

describe("QR masks and layout", () => {
  it("applies the eight mask formulas", () => {
    expect(qrMaskBit(0, 0, 0)).toBe(true);
    expect(qrMaskBit(0, 0, 1)).toBe(false);
    expect(qrMaskBit(1, 1, 0)).toBe(false);
    expect(qrMaskBit(2, 5, 3)).toBe(true);
    expect(qrMaskBit(3, 1, 2)).toBe(true);
    expect(qrMaskBit(4, 2, 3)).toBe(true);
    expect(qrMaskBit(5, 2, 3)).toBe(true);
    expect(qrMaskBit(6, 1, 1)).toBe(true);
    expect(qrMaskBit(6, 1, 5)).toBe(false);
    expect(qrMaskBit(7, 1, 1)).toBe(false);
    expect(qrMaskBit(7, 0, 0)).toBe(true);
  });

  it("leaves exactly the data and remainder modules free in versions 1-10", () => {
    const codewords = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
    const remainder = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];
    for (let v = 1; v <= 10; v++) {
      const free = qrFunctionMask(v)
        .flat()
        .filter((x) => !x).length;
      expect(free).toBe(codewords[v] * 8 + remainder[v]);
    }
  });
});

describe("QR data segments", () => {
  it("reads alphanumeric, numeric and byte segments", () => {
    // "AC-42" alphanumeric, then "01234567" numeric, then "ü" as UTF-8 bytes.
    const bits =
      "0010" +
      bin(5, 9) +
      bin(10 * 45 + 12, 11) +
      bin(41 * 45 + 4, 11) +
      bin(2, 6) +
      "0001" +
      bin(8, 10) +
      bin(12, 10) +
      bin(345, 10) +
      bin(67, 7) +
      "0100" +
      bin(2, 8) +
      bin(0xc3, 8) +
      bin(0xbc, 8) +
      "0000";
    const out = qrParseData(bitsToCodewords(bits, 16), 1);
    expect(out.text).toBe("AC-4201234567ü");
    expect(out.segments.map((s) => s.mode)).toEqual(["alphanumeric", "numeric", "byte"]);
  });

  it("uses the longer character counts from version 10", () => {
    const bits = "0100" + bin(2, 16) + bin(65, 8) + bin(66, 8) + "0001" + bin(1, 12) + bin(7, 4) + "0000";
    expect(qrParseData(bitsToCodewords(bits, 20), 10).text).toBe("AB7");
  });
});

describe("QR decoding", () => {
  it("decodes matrices from a separate encoder (versions 1, 2 and 7)", () => {
    for (const f of QR_FIXTURES) {
      const out = decodeQrMatrix(matrixOf(f));
      expect(out.text).toBe(f.text);
      expect([out.version, out.ecLevel, out.mask]).toEqual([f.version, f.ecLevel, f.mask]);
      expect(out.formatDistance).toBe(0);
    }
  });

  it("still finds the format when one copy is damaged", () => {
    const f = QR_FIXTURES[1];
    const m = matrixOf(f);
    for (let c = 0; c <= 5; c++) m[8][c] = !m[8][c];
    expect(decodeQrMatrix(m).text).toBe(f.text);
  });

  it("reports a damaged data area instead of returning wrong text", () => {
    const f = QR_FIXTURES[0];
    const m = matrixOf(f);
    m[f.size - 1][f.size - 1] = !m[f.size - 1][f.size - 1];
    expect(() => decodeQrMatrix(m)).toThrow("error check");
  });

  it("rejects something that is not a QR code", () => {
    expect(() => decodeQrMatrix(Array.from({ length: 21 }, () => new Array(21).fill(false)))).toThrow("finder");
    expect(() => decodeQrMatrix([[true, false]])).toThrow();
  });

  it("checks Reed-Solomon syndromes", () => {
    expect(rsBlockIsClean([0, 0, 0, 0], 2)).toBe(true);
    expect(rsBlockIsClean([1, 0, 0, 0], 2)).toBe(false);
  });

  it("reads the matrix back from QrCodeSvg-style markup, with or without a margin", () => {
    for (const margin of [0, 2]) {
      const f = QR_FIXTURES[2];
      const m = matrixOf(f);
      const total = f.size + margin * 2;
      const d = [];
      m.forEach((row, r) => row.forEach((dark, c) => dark && d.push(`M${c + margin},${r + margin}h1v1h-1z`)));
      const svg = `<div style="width:40px"><svg viewBox="0 0 ${total} ${total}" aria-label="Scan QR"><rect width="${total}" height="${total}" fill="#FFFFFF"></rect><path d="${d.join(" ")}" fill="#000000"></path></svg></div>`;
      expect(matrixFromQrSvg(svg)).toEqual(m);
      expect(qrSvgMarginModules(svg)).toBe(margin);
      expect(decodeQrSvg(svg).text).toBe(f.text);
    }
  });
});
