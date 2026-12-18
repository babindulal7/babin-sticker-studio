// Packing and physical geometry of the print document, per paper setup, driven through the Print page UI.
const L = require("./lib.cjs");
const fs = require("fs");
const T = { t1: [32, 10], t1l: [45, 15], t2: [38, 19], t2x: [51, 25], t2l: [45, 25], tc: [98, 15], t2m: [62, 29], t3: [70, 30], t4: [100, 45], tp: [32, 10], tq: [51, 25], tsq: [40, 40], tcr: [30, 30], tov: [51, 25] };
const PORT = Number(process.argv[2] || 4400);
const queueMixed = () =>
  Object.keys(T).map((tid, i) => ({
    item: { id: `g${i}`, sku: `GEO-${tid.toUpperCase()}-01`, name: `Geometry ${tid}`, category: i % 2 ? "Lens" : "Camera" },
    templateId: tid,
    qty: 3,
    copies: true,
    options: { theme: ["light", "dark", "warning"][i % 3], codeType: "qr" },
  }));

function check(a, { margin, gap, pageW, pageH, roll }) {
  const rows = [];
  const problems = [];
  a.sheets.forEach((s) => {
    if (!roll && (Math.abs(s.wMm - pageW) > 0.05 || Math.abs(s.hMm - pageH) > 0.05)) problems.push(`sheet ${s.si} is ${s.wMm} x ${s.hMm}, expected ${pageW} x ${pageH}`);
    s.labels.forEach((l) => {
      const [w, h] = T[l.templateId] || [NaN, NaN];
      const nomW = l.rotated ? h : w,
        nomH = l.rotated ? w : h;
      rows.push({ si: s.si, tid: l.templateId, sku: l.sku, rotated: l.rotated, nominal: `${w} x ${h}`, x: l.xMm, y: l.yMm, w: l.wMm, h: l.hMm, dW: +(l.wMm - nomW).toFixed(4), dH: +(l.hMm - nomH).toFixed(4), innerW: l.innerWmm, innerH: l.innerHmm, dashed: l.dashed });
      if (!roll) {
        if (l.xMm < margin - 0.02 || l.yMm < margin - 0.02 || l.xMm + l.wMm > pageW - margin + 0.02 || l.yMm + l.hMm > pageH - margin + 0.02) problems.push(`${l.sku} outside margin: x ${l.xMm} y ${l.yMm} w ${l.wMm} h ${l.hMm}`);
      }
    });
    if (!roll)
      for (let i = 0; i < s.labels.length; i++)
        for (let j = i + 1; j < s.labels.length; j++) {
          const p = s.labels[i],
            q = s.labels[j];
          const dx = Math.max(q.xMm - (p.xMm + p.wMm), p.xMm - (q.xMm + q.wMm));
          const dy = Math.max(q.yMm - (p.yMm + p.hMm), p.yMm - (q.yMm + q.hMm));
          const sep = Math.max(dx, dy);
          if (sep < -0.01) problems.push(`OVERLAP ${p.sku} / ${q.sku} by ${(-sep).toFixed(3)} mm`);
          else if (sep < gap - 0.02) problems.push(`gap ${sep.toFixed(3)} mm < ${gap} between ${p.sku} / ${q.sku}`);
        }
  });
  return { rows, problems };
}

(async () => {
  const browser = await L.launch();
  const out = [];
  const setups = [
    { name: "a4-portrait", pageW: 210, pageH: 297 },
    { name: "a4-landscape", orientation: "landscape", pageW: 297, pageH: 210 },
    { name: "a3-portrait", paper: "A3", pageW: 297, pageH: 420 },
    { name: "letter-portrait", paper: "Letter", pageW: 215.9, pageH: 279.4 },
    { name: "a4-cutguides-on", cutGuides: true, pageW: 210, pageH: 297 },
    { name: "a4-margin0-gap0", margin: 0, gap: 0, pageW: 210, pageH: 297 },
    { name: "roll", paper: "Roll", roll: true },
    { name: "a4-cutguides-then-roll", cutGuides: true, paper: "Roll", roll: true },
  ];
  for (const su of setups.filter((s) => !process.argv[3] || process.argv[3].split(",").includes(s.name))) {
    const { page, context, consoleMsgs } = await L.openApp(browser, { port: PORT, queue: queueMixed(), settings: { codeOnSmallLabels: true } });
    if (su.cutGuides) await page.locator("button", { hasText: /Cut Guides/ }).click();
    if (su.paper) await page.selectOption("#paperFormatSelect", su.paper);
    if (su.orientation) await page.selectOption("#sheetOrientationSelect", su.orientation);
    if (su.margin != null) await page.locator("#sheetMarginSlider").fill(String(su.margin));
    if (su.gap != null) await page.locator("#stickerGapSlider").fill(String(su.gap));
    await page.waitForTimeout(600);
    const st = await L.status(page);
    const ui = await page.evaluate(() => ({
      margin: document.querySelector('output[for="sheetMarginSlider"]')?.textContent,
      gap: document.querySelector('output[for="stickerGapSlider"]')?.textContent,
      cut: [...document.querySelectorAll("button")].find((b) => /Cut Guides/.test(b.textContent))?.textContent || null,
      pager: document.querySelector(".prt-pager-text")?.textContent,
    }));
    // preview positions (page 1) in mm, for parity with the print document
    const preview = await page.evaluate(() => {
      const sheet = document.querySelector(".prt-sheet");
      if (!sheet) return null;
      const sr = sheet.getBoundingClientRect();
      const k = sr.width / parseFloat(sheet.style.width) ; // 1
      const pxPerMm = parseFloat(sheet.style.width) / 1; // filled below by caller with pageW
      return { w: sr.width, h: sr.height, labels: [...sheet.querySelectorAll("[data-sku]")].map((el) => { const r = el.getBoundingClientRect(); return { sku: el.dataset.sku, tid: el.dataset.templateId, x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height }; }) };
    });
    await page.screenshot({ path: `${L.OUT}/r2-geo-${su.name}-ui.png` });
    const html = await L.capturePrint(page);
    const rec = { setup: su.name, button: st.button, reason: st.reason, ui, jobStatus: (st.jobStatus || "").replace(/\n+/g, " | ").slice(0, 700), console: consoleMsgs.slice(0, 3) };
    if (!html) {
      rec.error = "no print document";
      out.push(rec);
      console.log(JSON.stringify(rec));
      await context.close();
      continue;
    }
    fs.writeFileSync(`${L.OUT}/r2-geo-${su.name}.html`, html);
    const a = await L.analyzeDoc(browser, html, { name: `r2-geo-${su.name}` });
    const margin = su.margin != null ? su.margin : parseFloat(ui.margin) || 5;
    const gap = su.gap != null ? su.gap : parseFloat(ui.gap) || 1.5;
    const c = check(a, { margin, gap, pageW: su.pageW, pageH: su.pageH, roll: su.roll });
    rec.pageRules = a.pageRules;
    rec.pdf = a.pdf;
    rec.sheets = a.sheets.map((s) => ({ w: s.wMm, h: s.hMm, page: s.pageName, labels: s.labels.length }));
    rec.labels = c.rows.length;
    rec.problems = c.problems;
    rec.maxDev = { dW: Math.max(...c.rows.map((r) => Math.abs(r.dW))), dH: Math.max(...c.rows.map((r) => Math.abs(r.dH))) };
    rec.rotated = c.rows.filter((r) => r.rotated).length;
    rec.dashedEls = c.rows.reduce((n, r) => n + r.dashed, 0);
    rec.qrDecoded = a.sheets.flatMap((s) => s.labels).filter((l) => l.qr.length).map((l) => l.qr[0].decoded === l.sku).reduce((o, v) => ((o[v] = (o[v] || 0) + 1), o), {});
    rec.fonts = { faces: a.fontFaces.length, allData: a.fontFaces.every((f) => f.dataUrl && !f.remote), labelFont: [...new Set(a.sheets.flatMap((s) => s.labels).map((l) => l.fontFamily))] };
    rec.logos = a.sheets.flatMap((s) => s.labels).reduce((o, l) => { o.total++; if (l.imgs.length && l.imgs.every((i) => i.data && i.ok)) o.ok++; return o; }, { total: 0, ok: 0 });
    rec.externalRequests = a.externalRequests;
    rec.transforms = a.transformsOnPages;
    if (preview && su.pageW) {
      const k = preview.w / su.pageW;
      const first = a.sheets[0].labels;
      let maxD = 0;
      let missing = 0;
      for (const pl of preview.labels) {
        const m = first.find((l) => l.sku === pl.sku && l.templateId === pl.tid && Math.abs(l.xMm - pl.x / k) < 0.3 && Math.abs(l.yMm - pl.y / k) < 0.3);
        if (!m) missing++;
        else maxD = Math.max(maxD, Math.abs(m.xMm - pl.x / k), Math.abs(m.yMm - pl.y / k), Math.abs(m.wMm - pl.w / k), Math.abs(m.hMm - pl.h / k));
      }
      rec.previewParity = { previewLabels: preview.labels.length, printPage1Labels: first.length, unmatched: missing, maxDiffMm: +maxD.toFixed(3) };
    }
    rec.rows = c.rows;
    out.push(rec);
    const { rows, ...short } = rec;
    console.log(JSON.stringify(short));
    await context.close();
  }
  fs.writeFileSync(`${L.OUT}/r2-geometry-${PORT}${process.argv[3] ? "-b" : ""}.json`, JSON.stringify(out, null, 1));
  // per-template deviation table (a4-portrait + roll)
  for (const name of ["a4-portrait", "roll"]) {
    const rec = out.find((o) => o.setup === name);
    if (!rec?.rows) continue;
    const by = {};
    for (const r of rec.rows) {
      const e = (by[r.tid] = by[r.tid] || { nominal: r.nominal, n: 0, w: new Set(), h: new Set(), maxDW: 0, maxDH: 0, rot: 0 });
      e.n++;
      e.w.add(r.rotated ? r.h : r.w);
      e.h.add(r.rotated ? r.w : r.h);
      e.maxDW = Math.max(e.maxDW, Math.abs(r.dW));
      e.maxDH = Math.max(e.maxDH, Math.abs(r.dH));
      if (r.rotated) e.rot++;
    }
    console.log(name);
    for (const [tid, e] of Object.entries(by)) console.log(`  ${tid} nominal ${e.nominal} measured w ${[...e.w].join("/")} h ${[...e.h].join("/")} maxDev ${e.maxDW}/${e.maxDH} n=${e.n} rotated=${e.rot}`);
  }
  await browser.close();
})();
