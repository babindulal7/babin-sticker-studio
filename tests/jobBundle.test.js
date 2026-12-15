import { describe, it, expect } from "vitest";
import {
  ARTWORK_PX_PER_MM,
  BUNDLE_KIND,
  PDF_MM_TOLERANCE,
  buildJobBundle,
  buildZip,
  bundleBase,
  bundleGeometryHash,
  checkArtworkPages,
  countFontStreams,
  crc32,
  cutBase,
  cutFilesFor,
  parsePltPaths,
  pdfPageBoxes,
  readArtworkPages,
  readZip,
  sha256Hex,
  svgCutPaths,
  verifyBundle,
} from "../src/utils/jobBundle.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";
import { renderPrintPdf } from "../src/utils/printUtils.js";

// Every fixture here is synthetic. The PDF is a stand-in with the same page objects the desktop
// app's PDF writer makes, and the sheets are stand-ins for the rendered preview. Whether a real print
// looks right is checked on the bench, not here.
const enc = new TextEncoder();
const dec = new TextDecoder();
const PT_PER_MM = 72 / 25.4;
const fixedNow = new Date("2026-12-09T10:00:00Z");
const createdAt = "2026-12-09T10:00:00.000Z";
const CUTTER_BLEED_MM = cutterSpacing({}).bleed; // the bleed PrintView draws labels with on cutter sheets

const fx3 = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };
const lens = { id: "i2", sku: "LNS-SIG-2470", name: "Sigma 24-70", category: "Lens" };
const line = (item, templateId, qty = 1) => ({
  item,
  templateId,
  qty,
  sequenceConfig: { enabled: qty > 1 },
  options: { theme: "light", codeType: "qr" },
});

// A PDF with one page per [width, height] in mm.
function fakePdf(sizesMm) {
  const kids = sizesMm.map((_, i) => `${3 + i} 0 R`).join(" ");
  const pages = sizesMm
    .map(
      ([w, h], i) =>
        `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(w * PT_PER_MM).toFixed(3)} ${(h * PT_PER_MM).toFixed(3)}] >>\nendobj\n`
    )
    .join("");
  return enc.encode(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${sizesMm.length} >>\nendobj\n${pages}%%EOF\n`
  );
}

function planA4(queue, extra = {}) {
  return planJob(queue, {
    paperSize: "A4",
    items: [fx3, lens],
    now: fixedNow,
    cutter: cutterSpacing({}),
    ...extra,
  });
}

// A stand-in for one rendered element: its data attributes and its inline style.
function fakeEl(attrs, style = {}) {
  return { getAttribute: (name) => (name in attrs ? attrs[name] : null), style };
}

// The sheets as the rendered print markup shows them for a plan, in the same form PrintView draws:
// a .page-sheet with one absolutely placed label per planned label, or one .roll-label per roll page.
function renderedSheets(plan, bleedMm) {
  return plan.pages.map((page) => {
    if (plan.paperSize === "Roll") {
      const p = page.items[0];
      return fakeEl({ "data-sku": p.entry.sku, "data-template-id": p.entry.templateId });
    }
    const labels = page.items.map((pl) =>
      fakeEl(
        { "data-sku": pl.entry.sku, "data-template-id": pl.entry.templateId },
        {
          left: `${(pl.x - bleedMm) * ARTWORK_PX_PER_MM}px`,
          top: `${(pl.y - bleedMm) * ARTWORK_PX_PER_MM}px`,
          width: `${(pl.w + 2 * bleedMm) * ARTWORK_PX_PER_MM}px`,
          height: `${(pl.h + 2 * bleedMm) * ARTWORK_PX_PER_MM}px`,
        }
      )
    );
    return { getAttribute: () => null, querySelectorAll: () => labels };
  });
}

// The labels read back from the rendered sheets of a plan.
function artworkFor(plan, bleedMm) {
  return readArtworkPages(renderedSheets(plan, bleedMm), { bleedMm });
}

// A bundle for a plan, with a PDF and sheets that match the plan.
function bundleFor(plan, extra = {}) {
  const sizes = Array.from({ length: plan.pages.length }, () => [plan.pageW, plan.pageH]);
  const cutterOn = extra.cutterOn ?? true;
  const bleedMm = cutterOn ? CUTTER_BLEED_MM : 0;
  return buildJobBundle({
    plan,
    pdfBytes: fakePdf(sizes),
    artworkPages: artworkFor(plan, bleedMm),
    cutterOn,
    createdAt,
    ...extra,
  });
}

// Rebuilds a bundle with some files or manifest fields changed. Checksums are updated afterwards, so
// only the check under test can catch the change.
function tamper(zipBytes, { files = () => {}, manifest = () => {} } = {}) {
  const entries = readZip(zipBytes).map((e) => ({ name: e.name, data: e.data.slice() }));
  files(entries);
  const manifestEntry = entries.find((e) => e.name.endsWith("-manifest.json"));
  const doc = JSON.parse(dec.decode(manifestEntry.data));
  for (const f of doc.files) {
    const entry = entries.find((e) => e.name === f.name);
    f.bytes = entry.data.length;
    f.sha256 = sha256Hex(entry.data);
  }
  manifest(doc);
  manifestEntry.data = enc.encode(`${JSON.stringify(doc, null, 2)}\n`);
  return buildZip(entries, { modified: new Date(doc.createdAt) });
}

describe("checksums and the zip container", () => {
  it("hashes like SHA-256", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
    );
    expect(sha256Hex("a".repeat(1000000))).toBe("cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
    expect(sha256Hex(enc.encode("abc"))).toBe(sha256Hex("abc"));
  });

  it("computes CRC-32 as zip files do", () => {
    expect(crc32(enc.encode("123456789"))).toBe(3421780262);
  });

  it("round-trips a zip file, reproducibly, and refuses damage", () => {
    const entries = () => [
      { name: "a.txt", data: "hello" },
      { name: "b.bin", data: new Uint8Array([0, 1, 2, 255]) },
    ];
    const zip = buildZip(entries(), { modified: fixedNow });
    const back = readZip(zip);
    expect(back.map((e) => e.name)).toEqual(["a.txt", "b.bin"]);
    expect(dec.decode(back[0].data)).toBe("hello");
    expect(Array.from(back[1].data)).toEqual([0, 1, 2, 255]);
    expect(sha256Hex(buildZip(entries(), { modified: fixedNow }))).toBe(sha256Hex(zip));

    const damaged = zip.slice();
    damaged[new TextDecoder("latin1").decode(damaged).indexOf("hello")] ^= 0x20;
    expect(() => readZip(damaged)).toThrow(/checksum/);

    const compressed = zip.slice();
    const dv = new DataView(compressed.buffer, compressed.byteOffset, compressed.byteLength);
    let central = -1;
    for (let i = 0; i < compressed.length - 4 && central < 0; i++) {
      if (dv.getUint32(i, true) === 0x02014b50) central = i;
    }
    dv.setUint16(central + 10, 8, true);
    expect(() => readZip(compressed)).toThrow(/compressed/);
  });
});

describe("reading the artwork PDF", () => {
  it("reads each page's size from its MediaBox", () => {
    expect(
      pdfPageBoxes(
        fakePdf([
          [210, 297],
          [148, 210],
        ])
      )
    ).toEqual([
      { widthMm: 210, heightMm: 297 },
      { widthMm: 148, heightMm: 210 },
    ]);
  });

  it("refuses bytes that are not a PDF", () => {
    expect(() => pdfPageBoxes(enc.encode("hello"))).toThrow(/not a PDF/);
  });

  it("accepts measured Chromium A3 rounding but rejects larger size drift", () => {
    const a3 = [{ widthMm: 297, heightMm: 420 }];
    expect(checkArtworkPages([{ widthMm: 297.011, heightMm: 420.201 }], a3).ok).toBe(true);
    expect(checkArtworkPages([{ widthMm: 297, heightMm: 420.26 }], a3).ok).toBe(false);
    expect(checkArtworkPages([{ widthMm: 210, heightMm: 297 }], a3).ok).toBe(false);
  });

  it("compares page sizes and counts with a tolerance", () => {
    const planned = [{ widthMm: 210, heightMm: 297 }];
    expect(checkArtworkPages([{ widthMm: 210 + PDF_MM_TOLERANCE / 2, heightMm: 297 }], planned).ok).toBe(true);
    const off = checkArtworkPages([{ widthMm: 210.5, heightMm: 297 }], planned);
    expect(off.ok).toBe(false);
    expect(off.errors[0]).toMatch(/Page 1 of the PDF is 210.5 x 297 mm/);
    const two = checkArtworkPages(
      [
        { widthMm: 210, heightMm: 297 },
        { widthMm: 210, heightMm: 297 },
      ],
      planned
    );
    expect(two.ok).toBe(false);
    expect(two.errors[0]).toMatch(/has 2 pages/);
  });

  it("counts embedded font programs", () => {
    expect(countFontStreams(enc.encode("/FontFile2 6 0 R /FontFile3 7 0 R"))).toBe(2);
  });
});

describe("reading cut files", () => {
  it("reads the paths of an HP-GL cut file", () => {
    expect(parsePltPaths("IN;\nPA;\nPU0,0;\nPU10,20;\nPD30,40,50,60;\nPU0,0;\n")).toEqual([
      [
        { X: 10, Y: 20 },
        { X: 30, Y: 40 },
        { X: 50, Y: 60 },
      ],
    ]);
  });

  it("refuses HP-GL that could move the cutter in an unplanned way", () => {
    expect(() => parsePltPaths("IN;\nSP1;\n")).toThrow(/may not hold/);
    expect(() => parsePltPaths("IN;\nPD10,10;\n")).toThrow(/before it moves/);
    expect(() => parsePltPaths("IN;\nPU1,2,3;\n")).toThrow(/missing/);
  });

  it("reads the cut paths of an SVG cut file", () => {
    expect(svgCutPaths('<svg><g id="cut-lines"><path d="M1,2 L3,4 L5,6 Z" /></g></svg>')).toEqual([
      [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
        { x: 5, y: 6 },
      ],
    ]);
  });
});

describe("checking the artwork's labels against the plan", () => {
  const plan = planA4([line(fx3, "t3", 3), line(lens, "t2x", 2)]);
  const build = (artworkPages) =>
    buildJobBundle({
      plan,
      pdfBytes: fakePdf([[plan.pageW, plan.pageH]]),
      artworkPages,
      cutterOn: true,
      createdAt,
    });

  it("reads back what the sheets show, to within rounding", () => {
    const read = artworkFor(plan, CUTTER_BLEED_MM);
    expect(read).toHaveLength(1);
    expect(read[0]).toHaveLength(plan.pages[0].items.length);
    const first = plan.pages[0].items[0];
    expect(read[0][0].sku).toBe(first.entry.sku);
    expect(Math.abs(read[0][0].x - first.x)).toBeLessThan(1e-9);
    expect(Math.abs(read[0][0].w - first.w)).toBeLessThan(1e-9);
  });

  it("accepts artwork whose labels match the plan", () => {
    expect(build(artworkFor(plan, CUTTER_BLEED_MM)).ok).toBe(true);
  });

  it("refuses artwork that was not read", () => {
    const r = build(null);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/were not read/);
  });

  it("refuses a label shown in the wrong place", () => {
    const read = artworkFor(plan, CUTTER_BLEED_MM);
    read[0][1].x += 0.5;
    const r = build(read);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/Page 1, label 2/);
  });

  it("refuses a label shown with the wrong SKU or label size", () => {
    const bySku = artworkFor(plan, CUTTER_BLEED_MM);
    bySku[0][0].sku = "OTHER-SKU-01";
    expect(build(bySku).errors[0]).toMatch(/the artwork shows OTHER-SKU-01/);
    const bySize = artworkFor(plan, CUTTER_BLEED_MM);
    bySize[0][0].templateId = "t1";
    expect(build(bySize).errors[0]).toMatch(/uses label size t1/);
  });

  it("refuses artwork with a label missing", () => {
    const read = artworkFor(plan, CUTTER_BLEED_MM);
    read[0].pop();
    expect(build(read).errors[0]).toMatch(/labels but the plan has/);
  });

  it("refuses a position that cannot be read", () => {
    const read = artworkFor(plan, CUTTER_BLEED_MM);
    read[0][0].x = NaN;
    expect(build(read).ok).toBe(false);
  });

  it("reads a roll page's label by its SKU and size, and checks the page count", () => {
    const roll = planJob([line(fx3, "t3", 2)], { paperSize: "Roll", items: [fx3], now: fixedNow });
    const sizes = roll.pages.map((p) => [p.items[0].t.w, p.items[0].t.h]);
    const read = artworkFor(roll, 0);
    expect(read).toHaveLength(2);
    expect(read[0][0].w).toBeNull();
    const ok = buildJobBundle({
      plan: roll,
      pdfBytes: fakePdf(sizes),
      artworkPages: read,
      cutterOn: false,
      createdAt,
    });
    expect(ok.ok).toBe(true);
    const short = buildJobBundle({
      plan: roll,
      pdfBytes: fakePdf(sizes),
      artworkPages: read.slice(1),
      cutterOn: false,
      createdAt,
    });
    expect(short.ok).toBe(false);
    expect(short.errors[0]).toMatch(/pages but the plan has 2/);
  });
});

describe("building a job bundle", () => {
  const plan = planA4([line(fx3, "t3", 3), line(lens, "t2x", 2)]);

  it("plans the test job", () => {
    expect(plan.ok).toBe(true);
    expect(plan.pages).toHaveLength(1);
  });

  it("holds the artwork, the cut files, a README and the manifest", () => {
    const b = bundleFor(plan);
    expect(b.ok).toBe(true);
    expect(b.errors).toEqual([]);
    const names = readZip(b.zip).map((e) => e.name);
    expect(names).toContain(`${bundleBase(plan.jobId, 1)}-artwork.pdf`);
    expect(names).toContain(`${cutBase(plan.jobId, 1)}-p1.plt`);
    expect(names).toContain(`${cutBase(plan.jobId, 1)}-p1.svg`);
    expect(names).toContain(`${bundleBase(plan.jobId, 1)}-README.txt`);
    expect(names).toContain(`${bundleBase(plan.jobId, 1)}-manifest.json`);
    expect(b.zipName).toBe(`babin-bundle-${plan.jobId}-r1.zip`);
  });

  it("records in its manifest that the labels were checked on the artwork", () => {
    const b = bundleFor(plan);
    expect(b.manifest.artwork.labelsChecked).toBe(true);
    expect(b.manifest.artwork.labelCount).toBe(plan.counts.placed);
  });

  it("verifies its own output and records the geometry it checked", () => {
    const b = bundleFor(plan);
    const check = verifyBundle(b.zip);
    expect(check.errors).toEqual([]);
    expect(check.ok).toBe(true);
    expect(check.manifest.kind).toBe(BUNDLE_KIND);
    expect(check.manifest.geometryHash).toBe(bundleGeometryHash(plan, { cutterOn: true }));
  });

  it("records the saved style versions the labels were made with (ST-C10)", () => {
    const ref = { id: "style-case", version: 3, name: "Case label" };
    const styled = planA4([{ ...line(fx3, "t3", 2), options: { theme: "warning", codeType: "qr", styleRef: ref } }]);
    const b = bundleFor(styled);
    expect(b.manifest.styles).toEqual([{ ...ref, labels: 2 }]);
    expect(verifyBundle(b.zip).ok).toBe(true);
    expect(bundleFor(plan).manifest).not.toHaveProperty("styles");
  });

  it("gives the same bytes every time for the same job and clock", () => {
    expect(sha256Hex(bundleFor(plan).zip)).toBe(sha256Hex(bundleFor(plan).zip));
  });

  it("names each revision's files apart", () => {
    const r2 = bundleFor(plan, { revision: 2 });
    expect(r2.ok).toBe(true);
    expect(r2.zipName).toBe(`babin-bundle-${plan.jobId}-r2.zip`);
    expect(readZip(r2.zip).some((e) => e.name === `${cutBase(plan.jobId, 2)}-p1.plt`)).toBe(true);
  });

  it("has no cut files when the cutter is off", () => {
    const b = bundleFor(plan, { cutterOn: false });
    expect(b.ok).toBe(true);
    expect(readZip(b.zip).some((e) => e.name.endsWith(".plt") || e.name.endsWith(".svg"))).toBe(false);
    expect(verifyBundle(b.zip).ok).toBe(true);
  });

  it("refuses artwork whose page count or size does not match the plan", () => {
    const artworkPages = artworkFor(plan, CUTTER_BLEED_MM);
    const wrongCount = buildJobBundle({
      plan,
      pdfBytes: fakePdf([
        [210, 297],
        [210, 297],
      ]),
      artworkPages,
      cutterOn: true,
      createdAt,
    });
    expect(wrongCount.ok).toBe(false);
    expect(wrongCount.errors[0]).toMatch(/has 2 pages/);
    const wrongSize = buildJobBundle({
      plan,
      pdfBytes: fakePdf([[297, 210]]),
      artworkPages,
      cutterOn: true,
      createdAt,
    });
    expect(wrongSize.ok).toBe(false);
    expect(wrongSize.errors[0]).toMatch(/Page 1 of the PDF is 297 x 210 mm/);
  });

  it("refuses a plan with problems, including an ID that cannot name files", () => {
    const badId = planA4([line(fx3, "t3", 1)], { jobId: "bad id!" });
    expect(badId.ok).toBe(false);
    const r = bundleFor(badId);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/problems to fix/);
  });

  it("refuses cut files where a label would sit on a registration mark", () => {
    // The label moves in the page items and in the manifest placements together, so the artwork
    // check agrees with the plan, and only the cut check can refuse the job.
    const at = (o) => ({ ...o, x: 6, y: 6 });
    const moved = {
      ...plan,
      pages: plan.pages.map((p, i) => (i === 0 ? { ...p, items: [at(p.items[0]), ...p.items.slice(1)] } : p)),
      manifest: {
        ...plan.manifest,
        pages: plan.manifest.pages.map((m, i) =>
          i === 0 ? { ...m, placements: [at(m.placements[0]), ...m.placements.slice(1)] } : m
        ),
      },
    };
    const r = bundleFor(moved);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/on a registration mark/);
  });

  it("keeps the job ID a reprint is given", () => {
    const again = planA4([line(fx3, "t3", 3)], {
      jobId: plan.jobId,
      now: new Date("2027-01-01T00:00:00Z"),
    });
    expect(again.jobId).toBe(plan.jobId);
  });

  it("refuses cutter marks on the thermal roll, but bundles the roll without them", () => {
    const roll = planJob([line(fx3, "t3", 2)], { paperSize: "Roll", items: [fx3], now: fixedNow });
    expect(roll.ok).toBe(true);
    const sizes = roll.pages.map((p) => [p.items[0].t.w, p.items[0].t.h]);
    const read = artworkFor(roll, 0);
    const withCutter = buildJobBundle({
      plan: roll,
      pdfBytes: fakePdf(sizes),
      artworkPages: read,
      cutterOn: true,
      createdAt,
    });
    expect(withCutter.ok).toBe(false);
    expect(withCutter.errors[0]).toMatch(/thermal roll/);
    const plain = buildJobBundle({
      plan: roll,
      pdfBytes: fakePdf(sizes),
      artworkPages: read,
      cutterOn: false,
      createdAt,
    });
    expect(plain.ok).toBe(true);
    expect(verifyBundle(plain.zip).ok).toBe(true);
  });

  it("bundles a multi-page job and checks every sheet", () => {
    const big = planA4([line(fx3, "t3", 30), line(lens, "t2x", 10)]);
    expect(big.ok).toBe(true);
    expect(big.pages.length).toBeGreaterThan(1);
    const b = bundleFor(big);
    expect(b.ok).toBe(true);
    const names = readZip(b.zip).map((e) => e.name);
    for (let n = 1; n <= big.pages.length; n++) {
      expect(names).toContain(`${cutBase(big.jobId, 1)}-p${n}.plt`);
      expect(names).toContain(`${cutBase(big.jobId, 1)}-p${n}.svg`);
    }
    expect(verifyBundle(b.zip).errors).toEqual([]);
    expect(b.manifest.counts.placed).toBe(40);
  });

  it("verifies a bundle made with a saved cutter profile, and hashes the profile", () => {
    const profile = {
      scaleX: 1.01,
      scaleY: 0.99,
      offsetX: 0.5,
      offsetY: -0.25,
      corner: "bottom-left",
      name: "Test cutter",
      version: 3,
    };
    const b = bundleFor(plan, { profile });
    expect(b.ok).toBe(true);
    expect(verifyBundle(b.zip).errors).toEqual([]);
    expect(b.manifest.profiles.cutter.corner).toBe("bottom-left");
    expect(bundleGeometryHash(plan, { cutterOn: true, profile })).toBe(b.manifest.geometryHash);
    expect(bundleGeometryHash(plan, { cutterOn: true })).not.toBe(b.manifest.geometryHash);
  });
});

// These values were captured from the implementation when this test was written. They change only when
// the planner, the templates or the cut geometry change on purpose; a change needs a new capture and a
// reason in the commit message. They are not an independent check of the geometry: the tests above are.
describe("regression fixture", () => {
  it("keeps the job ID, the cut files and the geometry of a fixed job the same", () => {
    const fixed = planA4([line(fx3, "t3", 3), line(lens, "t2x", 2)]);
    const cuts = cutFilesFor(fixed, { revision: 1 });
    expect(fixed.jobId).toBe("J-20261209-esagfw");
    expect(cuts).toHaveLength(1);
    expect(sha256Hex(cuts[0].plt.text)).toBe("aa92210cf4df35f22f30ebe6398b29666bf69ea05087e6bb5850bc634beeaa61");
    expect(sha256Hex(cuts[0].svg.text)).toBe("66c9cfcb48aeeda8b8de826c83bd5be1106b4a0be9edc84a284697c26ec7eee1");
    expect(bundleGeometryHash(fixed, { cutterOn: true })).toBe(
      "693e8c05c90164f50a9aa92cd99afaa7844901e3a4422e00b9f944dd377a0c39"
    );
  });
});

describe("catching a damaged or changed bundle", () => {
  const plan = planA4([line(fx3, "t3", 3), line(lens, "t2x", 2)]);
  const base = () => bundleFor(plan).zip;

  it("refuses a zip damaged in transit", () => {
    const bad = base().slice();
    bad[Math.floor(bad.length / 2)] ^= 0xff;
    const check = verifyBundle(bad);
    expect(check.ok).toBe(false);
    expect(check.errors[0]).toMatch(/checksum|damaged|cut short|not a zip/);
  });

  it("refuses a zip that is not a bundle", () => {
    const check = verifyBundle(buildZip([{ name: "x.txt", data: "hi" }]));
    expect(check.ok).toBe(false);
    expect(check.errors[0]).toMatch(/exactly one manifest/);
  });

  it("catches an artwork file that changed after export", () => {
    const entries = readZip(base()).map((e) => ({ name: e.name, data: e.data.slice() }));
    const art = entries.find((e) => e.name.endsWith("-artwork.pdf"));
    art.data[art.data.length - 3] ^= 0x01;
    const check = verifyBundle(buildZip(entries, { modified: new Date(createdAt) }));
    expect(check.ok).toBe(false);
    expect(check.errors.join(" ")).toMatch(/-artwork\.pdf does not match its checksum/);
  });

  it("catches a file the manifest does not list", () => {
    const entries = readZip(base()).map((e) => ({ name: e.name, data: e.data.slice() }));
    entries.push({ name: "notes.txt", data: "extra" });
    const check = verifyBundle(buildZip(entries, { modified: new Date(createdAt) }));
    expect(check.ok).toBe(false);
    expect(check.errors.join(" ")).toMatch(/notes\.txt is in the bundle but not listed/);
  });

  it("catches a PLT cut that no longer follows its label, with checksums updated", () => {
    const pltName = `${cutBase(plan.jobId, 1)}-p1.plt`;
    const bad = tamper(base(), {
      files: (entries) => {
        const e = entries.find((x) => x.name === pltName);
        const text = dec.decode(e.data).replace(/PU(?!0,0;)(\d+),(\d+);/, (m, x, y) => `PU${Number(x) + 40},${y};`);
        e.data = enc.encode(text);
      },
    });
    const check = verifyBundle(bad);
    expect(check.ok).toBe(false);
    expect(check.errors.join(" ")).toMatch(/no PLT cut path follows label/);
    expect(check.errors.join(" ")).not.toMatch(/checksum/);
  });

  it("catches an SVG cut path that no longer follows its label, with checksums updated", () => {
    const svgName = `${cutBase(plan.jobId, 1)}-p1.svg`;
    const bad = tamper(base(), {
      files: (entries) => {
        const e = entries.find((x) => x.name === svgName);
        const text = dec.decode(e.data);
        const at = text.indexOf('id="cut-lines"');
        const moved = text.slice(at).replace(/M(\d+(?:\.\d+)?),/, (m, x) => `M${Number(x) + 2},`);
        e.data = enc.encode(text.slice(0, at) + moved);
      },
    });
    const check = verifyBundle(bad);
    expect(check.ok).toBe(false);
    expect(check.errors.join(" ")).toMatch(/no SVG cut path follows label/);
  });

  it("catches a placement changed after the geometry hash was made", () => {
    const bad = tamper(base(), {
      manifest: (doc) => {
        doc.pages[0].placements[0].x += 1;
      },
    });
    const check = verifyBundle(bad);
    expect(check.ok).toBe(false);
    expect(check.errors.join(" ")).toMatch(/geometry hash/);
  });

  it("catches a SKU count that does not match the placed labels", () => {
    const bad = tamper(base(), {
      manifest: (doc) => {
        doc.skus[0].count += 1;
      },
    });
    const check = verifyBundle(bad);
    expect(check.ok).toBe(false);
    expect(check.errors.join(" ")).toMatch(/the SKU list says/);
  });
});

describe("the print-ready PDF", () => {
  it("is only made by the desktop app", async () => {
    const res = await renderPrintPdf("<html></html>", "Test");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/desktop app/);
  });
});
