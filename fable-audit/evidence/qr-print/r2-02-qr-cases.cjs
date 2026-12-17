// QR payload cases x every QR-carrying built-in template, decoded from the rendered print document with jsQR.
const L = require("./lib.cjs");
const fs = require("fs");
const TPL = { t1:[32,10], t1l:[45,15], t2:[38,19], t2x:[51,25], t2l:[45,25], tc:[98,15], t2m:[62,29], t3:[70,30], t4:[100,45], tsq:[40,40], tcr:[30,30], tov:[51,25] };
const PORT = Number(process.argv[2] || 4400);
const GOOD = "https://babinrentals.com/products/sony-fx3-cinema-camera";
const CASES = [
  { id: "plain", sku: "CAM-FX3-01" },
  { id: "leading-zeros", sku: "000123" },
  { id: "mixed-case", sku: "Cam-Fx3-01a" },
  { id: "ampersand", sku: "A&B-01" },
  { id: "spaces", sku: "CAM FX3 01" },
  { id: "slash", sku: "CAM/FX3/01" },
  { id: "hash", sku: "CAM#FX3-01" },
  { id: "percent", sku: "CAM%20FX3" },
  { id: "unicode", sku: "CÁM-Ω-01" },
  { id: "40-char", sku: "LGT-APUTURE-600D-PRO-KIT-BARNDOORS-000001" .slice(0,40) },
  { id: "padded-spaces", sku: "  PAD-01  " },
  { id: "url-plain", sku: "URL-FX3-01", qr_url: GOOD },
  { id: "url-ampersand", sku: "U&R/L #1%", qr_url: GOOD },
  { id: "url-unicode", sku: "ÜRL-Ω-02", qr_url: GOOD + "?ref=shelf#frag" },
  { id: "url-40-char", sku: "URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001", qr_url: GOOD },
  { id: "url-invalid", sku: "BADURL-01", qr_url: "not a url" },
  { id: "url-other-origin", sku: "EVIL-01", qr_url: "https://babinrentals.com.evil.example/products/x" },
  { id: "url-items-route", sku: "ITEMS-01", qr_url: "https://babinrentals.com/items/ITEMS-01" },
  { id: "url-http", sku: "HTTP-01", qr_url: "http://babinrentals.com/products/x" },
  { id: "numbered", sku: "NUM-FX6-01", qty: 3, sequenceConfig: { enabled: true } },
];
function expected(sku, qr_url, h) {
  const s = String(sku).trim();
  if (h < 25) return s;
  try {
    const u = new URL(String(qr_url || "").trim());
    if (u.protocol !== "https:" || u.origin !== "https://babinrentals.com" || !/^\/products\/[^/]+\/?$/.test(u.pathname)) return s;
    u.hash = ""; u.searchParams.set("sku", s); return u.toString();
  } catch { return s; }
}
// What a scanner integration would take as the identity from a decoded payload.
function identityOf(decoded) {
  if (decoded == null) return null;
  if (/^https?:/i.test(decoded)) { try { return new URL(decoded).searchParams.get("sku"); } catch { return null; } }
  return decoded;
}
(async () => {
  const browser = await L.launch();
  const rows = [];
  for (const [tid, [w, h]] of Object.entries(TPL)) {
    const queue = CASES.map((c, i) => ({
      item: { id: `c${i}`, sku: c.sku, name: `Case ${c.id}`, category: "Camera", ...(c.qr_url ? { qr_url: c.qr_url } : {}) },
      templateId: tid, qty: c.qty || 1, options: { theme: "light", codeType: "qr" },
      ...(c.sequenceConfig ? { sequenceConfig: c.sequenceConfig } : {}),
    }));
    const { page, context, consoleMsgs } = await L.openApp(browser, { port: PORT, queue, settings: { codeOnSmallLabels: true } });
    const st = await L.status(page);
    const html = await L.capturePrint(page);
    if (!html) { rows.push({ tid, error: "no print document", st }); await context.close(); continue; }
    if (tid === "t3" || tid === "t1") fs.writeFileSync(`${L.OUT}/r2-qr-cases-${tid}-${PORT}.html`, html);
    const a = await L.analyzeDoc(browser, html, { name: `r2-qr-cases-${tid}-${PORT}`, saveShots: false, savePdf: tid === "t3" || tid === "t1" });
    const labels = a.sheets.flatMap((s) => s.labels);
    // expected label list in queue order
    const exp = [];
    CASES.forEach((c) => {
      if (c.qty) for (let k = 0; k < c.qty; k++) exp.push({ c, sku: `NUM-FX6-${String(k + 1).padStart(2, "0")}` });
      else exp.push({ c, sku: c.sku });
    });
    for (const e of exp) {
      const cand = labels.filter((l) => l.sku === String(e.sku).trim());
      const l = cand[0];
      const want = expected(e.sku, e.c.qr_url, h);
      if (!l) { rows.push({ tid, case: e.c.id, sku: e.sku, expected: want, verdict: "MISSING LABEL" }); continue; }
      const q = l.qr[0];
      rows.push({
        tid, size: `${w}x${h}`, case: e.c.id, sku: e.sku, expected: want, decoded: q ? q.decoded : null, hasQr: !!q,
        identity: q ? identityOf(q.decoded) : null,
        match: q ? q.decoded === want : false,
        identityMatch: q ? identityOf(q.decoded) === String(e.sku).trim() : false,
        modules: q?.modules, marginModules: q?.marginModules, moduleMm: q?.moduleMmX, moduleMmY: q?.moduleMmY, svgW: q?.svgWmm, svgH: q?.svgHmm,
        quiet: q?.quietModules, quietMin: q?.quietMin, printedText: l.text, labelCount: cand.length, wMm: l.wMm, hMm: l.hMm, rotated: l.rotated,
      });
    }
    console.log(tid, "labels", labels.length, "expected", exp.length, "status:", st.button, "| warnings:", (st.jobStatus || "").split("\n").filter((x) => /QR|below|dense|scan/i.test(x)).join(" || ").slice(0, 600));
    if (consoleMsgs.length) console.log("  console:", consoleMsgs.slice(0, 3));
    await context.close();
  }
  fs.writeFileSync(`${L.OUT}/r2-qr-cases-${PORT}.json`, JSON.stringify(rows, null, 1));
  const bad = rows.filter((r) => !r.match);
  console.log("rows", rows.length, "mismatch/undecoded", bad.length);
  for (const r of bad) console.log(JSON.stringify({ tid: r.tid, case: r.case, expected: r.expected, decoded: r.decoded, hasQr: r.hasQr, moduleMm: r.moduleMm, verdict: r.verdict }));
  await browser.close();
})();
