// (a) Roll paper chosen on the Print page while Settings still say A4: what module size prints, and what the job status says.
// (b) Vinyl cutter mode: print document (marks, outlines, bleed) and the SVG / PLT cut files against the label boxes.
const L = require("./lib.cjs");
const fs = require("fs");
const GOOD = "https://babinrentals.com/products/sony-fx3-cinema-camera";
const say = (k, v) => console.log(`[${k}]`, typeof v === "string" ? v : JSON.stringify(v));
(async () => {
  const browser = await L.launch();
  const out = {};
  // ---------- (a) roll ----------
  const rollQueue = ["t1", "t1l", "t2", "t2x", "t2l", "tc", "t2m", "t3", "t4", "tsq", "tcr", "tov"].flatMap((tid) => [
    { item: { id: `s-${tid}`, sku: "CAM-FX3-01", name: "Sony FX3 Body", category: "Camera" }, templateId: tid, qty: 1, options: { theme: "light", codeType: "qr" } },
    { item: { id: `u-${tid}`, sku: "URL-FX3-01", name: "Sony FX3 Body", category: "Camera", qr_url: GOOD }, templateId: tid, qty: 1, options: { theme: "light", codeType: "qr" } },
  ]);
  for (const [name, settings, switchUi] of [
    ["roll-via-print-page (Settings paper A4)", { codeOnSmallLabels: true }, true],
    ["roll-via-settings (Settings paper Roll)", { codeOnSmallLabels: true, paperSize: "Roll" }, false],
  ]) {
    const { page, context } = await L.openApp(browser, { queue: rollQueue, settings });
    if (switchUi) await page.selectOption("#paperFormatSelect", "Roll");
    await page.waitForTimeout(600);
    const st = await L.status(page);
    const html = await L.capturePrint(page);
    const a = await L.analyzeDoc(browser, html, { name: `r2-${name.split(" ")[0]}` });
    fs.writeFileSync(`${L.OUT}/r2-${name.split(" ")[0]}.html`, html);
    const rows = a.sheets.map((s) => {
      const l = s.labels[0];
      const q = l.qr[0];
      return { tid: s.pageName, sku: l.sku || (l.text.match(/(CAM|URL)-FX3-01/) || [])[0], moduleMm: q?.moduleMmX, modules: q?.modules, margin: q?.marginModules, decoded: q?.decoded, quietMin: q?.quietMin };
    });
    out[name] = { button: st.button, warnings: (st.jobStatus || "").split("\n").filter((x) => /QR|below|dot|scan/i.test(x)), rows };
    say(name, { button: st.button, status: (st.jobStatus || "").replace(/\n+/g, " | ").slice(0, 1200) });
    for (const r of rows) console.log("   ", JSON.stringify(r), r.moduleMm < 0.375 ? "<0.375" : "");
    await context.close();
  }
  // ---------- (b) cutter ----------
  {
    const queue = ["t2x", "t3", "t4", "t2m", "tc", "t1l"].map((tid, i) => ({ item: { id: `c${i}`, sku: `CUT-${tid.toUpperCase()}-01`, name: `Cutter ${tid}`, category: "Camera" }, templateId: tid, qty: 2, copies: true, options: { theme: ["light", "dark", "warning"][i % 3], codeType: "qr" } }));
    const { page, context } = await L.openApp(browser, { queue, settings: { codeOnSmallLabels: true } });
    await page.locator("button", { hasText: /Vinyl cutter sheet/ }).click();
    await page.waitForTimeout(700);
    const st = await L.status(page);
    say("cutter status", { button: st.button, reason: st.reason, status: (st.jobStatus || "").replace(/\n+/g, " | ").slice(0, 600) });
    await page.screenshot({ path: `${L.OUT}/r2-ui-cutter.png` });
    const files = {};
    for (const kind of ["svg", "plt"]) {
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }).catch(() => null), page.locator("button", { hasText: `Cut file (.${kind})` }).click()]);
      if (dl) {
        const p = `${L.OUT}/r2-cut-${dl.suggestedFilename()}`;
        await dl.saveAs(p);
        files[kind] = p;
        say(`cut ${kind} saved`, dl.suggestedFilename());
      } else say(`cut ${kind}`, "no download event");
    }
    const html = await L.capturePrint(page);
    fs.writeFileSync(`${L.OUT}/r2-cutter-print.html`, html);
    const a = await L.analyzeDoc(browser, html, { name: "r2-cutter-print" });
    const labels = a.sheets[0].labels;
    // wrapper box includes the bleed; inner box is the artwork (cut line)
    const extra = await (async () => {
      const ctx = await browser.newContext();
      const pg = await ctx.newPage();
      await pg.addInitScript(() => {
        window.print = () => {};
      });
      await pg.setContent(html, { waitUntil: "load" });
      await pg.emulateMedia({ media: "print" });
      const r = await pg.evaluate(() => {
        const sheet = document.querySelector(".page-sheet");
        const sr = sheet.getBoundingClientRect();
        const mm = (v) => Math.round((v / (96 / 25.4)) * 1000) / 1000;
        return {
          labels: [...sheet.querySelectorAll("[data-sku]")].map((el) => {
            const art = el.querySelector(":scope > div > div");
            const ar = art.getBoundingClientRect();
            const wr = el.getBoundingClientRect();
            return { sku: el.dataset.sku, tid: el.dataset.templateId, cut: { x: mm(ar.left - sr.left), y: mm(ar.top - sr.top), w: mm(ar.width), h: mm(ar.height) }, bleedBox: { x: mm(wr.left - sr.left), y: mm(wr.top - sr.top), w: mm(wr.width), h: mm(wr.height) }, bleedBg: el.style.background, outline: art.style.border };
          }),
          marks: [...sheet.children].filter((c) => !c.hasAttribute("data-sku")).map((c) => ({ tag: c.tagName, w: mm(c.getBoundingClientRect().width), h: mm(c.getBoundingClientRect().height), text: c.textContent.replace(/\s+/g, " ").slice(0, 120), svgChildren: c.querySelectorAll("*").length })),
        };
      });
      await ctx.close();
      return r;
    })();
    out.cutter = { pageRules: a.pageRules, pdf: a.pdf, labels: extra.labels, marks: extra.marks };
    say("cutter print doc", { pageRules: a.pageRules, pdf: a.pdf, marks: extra.marks, outlines: [...new Set(extra.labels.map((l) => l.outline))], bleed: extra.labels.slice(0, 3) });
    // cut files
    if (files.svg) {
      const svg = fs.readFileSync(files.svg, "utf8");
      say("cut svg head", svg.slice(0, 500).replace(/\s+/g, " "));
      const rects = [...svg.matchAll(/<(rect|path)[^>]*>/g)].map((m) => m[0]);
      const rr = [...svg.matchAll(/<rect[^>]*x="([\d.-]+)"[^>]*y="([\d.-]+)"[^>]*width="([\d.-]+)"[^>]*height="([\d.-]+)"/g)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] }));
      out.cutSvg = { elements: rects.length, rects: rr, head: svg.slice(0, 400) };
      let maxD = 0,
        unmatched = 0;
      for (const l of extra.labels) {
        const m = rr.find((r) => Math.abs(r.x - l.cut.x) < 0.5 && Math.abs(r.y - l.cut.y) < 0.5);
        if (!m) unmatched++;
        else maxD = Math.max(maxD, Math.abs(m.x - l.cut.x), Math.abs(m.y - l.cut.y), Math.abs(m.w - l.cut.w), Math.abs(m.h - l.cut.h));
      }
      say("cut svg vs print labels", { svgRects: rr.length, printLabels: extra.labels.length, unmatched, maxDiffMm: +maxD.toFixed(3), sample: rr.slice(0, 2), sampleLabel: extra.labels.slice(0, 2).map((l) => l.cut) });
    }
    if (files.plt) {
      const plt = fs.readFileSync(files.plt, "utf8");
      const cmds = plt.split(";").filter(Boolean);
      const pd = cmds.filter((c) => c.startsWith("PD")).length;
      const pu = cmds.filter((c) => c.startsWith("PU")).length;
      out.cutPlt = { bytes: plt.length, head: plt.slice(0, 200), pu, pd };
      say("cut plt", { bytes: plt.length, head: plt.slice(0, 160), penUp: pu, penDown: pd });
    }
    await context.close();
  }
  fs.writeFileSync(`${L.OUT}/r2-roll-cutter.json`, JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => {
  console.log("SCRIPT ERROR", String(e).slice(0, 800));
  process.exit(1);
});
