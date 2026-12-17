// QR physical quality: every QR template x 3 themes x {SKU payload, product-URL payload}, sheet (A4).
const L = require("./lib.cjs"); const fs = require("fs");
const TPL = { t1:[32,10], t1l:[45,15], t2:[38,19], t2x:[51,25], t2l:[45,25], tc:[98,15], t2m:[62,29], t3:[70,30], t4:[100,45], tsq:[40,40], tcr:[30,30], tov:[51,25] };
const GOOD = "https://babinrentals.com/products/sony-fx3-cinema-camera";
(async () => {
  const browser = await L.launch(); const rows = [];
  for (const theme of ["light", "dark", "warning"]) {
    const queue = [];
    for (const tid of Object.keys(TPL)) {
      queue.push({ item: { id: `s-${tid}`, sku: `CAM-FX3-01`, name: "Sony FX3 Body", category: "Camera" }, templateId: tid, qty: 1, options: { theme, codeType: "qr" } });
      queue.push({ item: { id: `u-${tid}`, sku: `URL-FX3-01`, name: "Sony FX3 Body", category: "Camera", qr_url: GOOD }, templateId: tid, qty: 1, options: { theme, codeType: "qr" } });
    }
    const { page, context } = await L.openApp(browser, { queue, settings: { codeOnSmallLabels: true } });
    const st = await L.status(page);
    console.log(theme, st.button, "\n", (st.jobStatus || "").replace(/\n+/g, " | ").slice(0, 900));
    const html = await L.capturePrint(page);
    fs.writeFileSync(`${L.OUT}/r2-quality-${theme}.html`, html);
    const a = await L.analyzeDoc(browser, html, { name: `r2-quality-${theme}`, saveShots: theme !== "light" ? false : false });
    for (const l of a.sheets.flatMap((s) => s.labels)) {
      const q = l.qr[0]; const [w, h] = TPL[l.templateId];
      const want = l.sku === "URL-FX3-01" && h >= 25 ? `${GOOD}?sku=URL-FX3-01` : l.sku;
      rows.push({ theme, tid: l.templateId, size: `${w}x${h}`, sku: l.sku, expected: want, decoded: q?.decoded ?? null, match: q?.decoded === want, modules: q?.modules, margin: q?.marginModules,
        moduleMm: q?.moduleMmX, moduleMmY: q?.moduleMmY, svgW: q?.svgWmm, svgH: q?.svgHmm, quiet: q?.quietModules, quietMin: q?.quietMin, boxed: q?.quietDom?.boxed, labelBg: q?.quietDom?.labelBg, fill: q?.fill, boxBg: q?.boxBg, rotated: l.rotated });
    }
    console.log(" pdf", JSON.stringify(a.pdf));
    await context.close();
  }
  fs.writeFileSync(`${L.OUT}/r2-qr-quality.json`, JSON.stringify(rows, null, 1));
  for (const r of rows) console.log([r.theme, r.tid, r.size, r.sku.slice(0,3), r.match ? "OK" : "MISMATCH:" + r.decoded, r.modules, "m" + r.margin, r.moduleMm, "sq" + (Math.abs(r.svgW - r.svgH) < 0.005), "q", r.quietMin, JSON.stringify(r.quiet), r.boxed ? "boxed" : "open", r.fill, r.boxBg, r.labelBg, r.rotated ? "ROT" : ""].join(" "));
  await browser.close();
})();
