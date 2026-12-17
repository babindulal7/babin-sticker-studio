const L = require("./lib.cjs"); const fs = require("fs");
const TPL = ["t1","t1l","t2","t2x","t2l","tc","t2m","t3","t4","tsq","tcr","tov"];
const SKUS = ["FX3-01", "CAM-FX3-01", "LGT-APU-600D-PRO-01", "000123", "A&B 01/#%", "CÁM-Ω-01", "LNS-É01", "LNS-01", "ΩΩΩ"];
(async () => {
  const browser = await L.launch(); const rows = [];
  for (const theme of ["light", "warning", "dark"]) {
    const queue = [];
    for (const tid of TPL) for (const sku of SKUS) {
      if (theme !== "light" && !["FX3-01", "CAM-FX3-01"].includes(sku)) continue;
      queue.push({ item: { id: `${tid}-${sku}`, sku, name: "Barcode case", category: "Lens" }, templateId: tid, qty: 1, options: { theme, codeType: "barcode" } });
    }
    const { page, context } = await L.openApp(browser, { queue, settings: { codeOnSmallLabels: true } });
    const st = await L.status(page);
    console.log(theme, st.button, st.disabled, st.reason, "\n", (st.jobStatus || "").split("\n").filter((x) => /barcode|bars|QR|below|thin|SKU/i.test(x)).join(" || ").slice(0, 1500));
    const html = await L.capturePrint(page);
    if (!html) { console.log("NO DOC"); await context.close(); continue; }
    fs.writeFileSync(`${L.OUT}/r2-barcode-${theme}.html`, html);
    const a = await L.analyzeDoc(browser, html, { name: `r2-barcode-${theme}`, saveShots: false });
    for (const l of a.sheets.flatMap((s) => s.labels)) {
      const b = l.bars[0], q = l.qr[0];
      rows.push({ theme, tid: l.templateId, sku: l.sku, drawn: b ? "barcode" : q ? "qr" : "none", decoded: b ? b.decoded : q ? q.decoded : null, format: b?.format || (q ? "QR" : null),
        barMm: b?.narrowBarMm, quietL: b?.quietLeftMm, quietR: b?.quietRightMm, quietMods: b?.quietLeftModules, wMm: b?.svgWmm, hMm: b?.svgHmm, human: b?.humanReadable, aria: b?.aria, qrModuleMm: q?.moduleMmX, text: l.text.slice(0, 60), rotated: l.rotated });
    }
    await context.close();
  }
  fs.writeFileSync(`${L.OUT}/r2-barcode.json`, JSON.stringify(rows, null, 1));
  for (const r of rows) console.log([r.theme, r.tid, JSON.stringify(r.sku), r.drawn, r.format, "dec=" + JSON.stringify(r.decoded), r.decoded === r.sku ? "MATCH" : "DIFF", "bar", r.barMm, "quiet", r.quietL, r.quietR, "(" + r.quietMods + " mod)", "h", r.hMm, "w", r.wMm, r.human ? "HRT" : "", r.qrModuleMm || "", r.rotated ? "ROT" : ""].join(" "));
  await browser.close();
})();
