// Job history, duplicate-print warning, reprint, and error handling, through the UI of the built app.
const L = require("./lib.cjs");
const fs = require("fs");
const PORT = Number(process.argv[2] || 4400);
const log = [];
const say = (k, v) => {
  log.push({ step: k, observed: v });
  console.log(`[${k}]`, typeof v === "string" ? v : JSON.stringify(v));
};
const Q = () => [
  { item: { id: "a1", sku: "CAM-FX3-01", name: "Sony FX3 Body", category: "Camera" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr" } },
  { item: { id: "a2", sku: "LNS-2470", name: "Sigma 24-70", category: "Lens" }, templateId: "t2x", qty: 1, options: { theme: "light", codeType: "qr" } },
];
const hist = (page) =>
  page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("babin_job_history") || "null");
    const ev = raw?.events || raw || [];
    return Array.isArray(ev) ? ev.map((e) => `${e.type}${e.labels ? `(${e.labels.length})` : ""}`) : Object.keys(raw || {});
  });
const panel = (page) => page.evaluate(() => document.querySelector("#job-history")?.innerText?.replace(/\n+/g, " | ").slice(0, 900));
const warn = (page) =>
  page.evaluate(() => ({
    already: document.querySelector('[data-testid="already-printed-warning"]')?.innerText || null,
    repeat: document.querySelector('[data-testid="repeat-copies-warning"]')?.innerText || null,
    block: document.querySelector('[data-testid="print-block-reason"]')?.innerText || null,
    disabled: document.querySelector('[data-testid="primary-print-button"]')?.disabled,
    button: document.querySelector('[data-testid="primary-print-button"]')?.innerText,
    toast: [...document.querySelectorAll(".ui-toast, [class*=toast]")].map((n) => n.innerText).join(" | ") || null,
  }));
const shot = (page, n) => page.screenshot({ path: `${L.OUT}/r2-ui-${n}.png`, fullPage: false });

(async () => {
  const browser = await L.launch();
  // ---------- D. history lifecycle ----------
  {
    const { page, context, consoleMsgs } = await L.openApp(browser, { port: PORT, queue: Q() });
    say("D0 before print", { hist: await hist(page), w: await warn(page) });
    const html = await L.capturePrint(page);
    say("D1 after Print click (dialog outcome unknown to a browser)", { doc: !!html, hist: await hist(page), w: await warn(page) });
    await shot(page, "D1-awaiting");
    // click Print again while awaiting
    await page.click('[data-testid="primary-print-button"]', { force: true }).catch(() => {});
    say("D1b print again while awaiting", { docs: await page.evaluate(() => window.__printDocs.length), w: await warn(page) });
    // operator says: one printed, one did not
    const boxes = page.locator(".imp-job input[type=checkbox], [class*=await] input[type=checkbox]");
    const awaiting = await page.evaluate(() => [...document.querySelectorAll("input[type=checkbox]")].filter((i) => /copy \d/.test(i.closest("label")?.innerText || "")).map((i) => i.closest("label").innerText.trim()));
    say("D2 awaiting checkboxes", awaiting);
    await page.locator("label", { hasText: "LNS-2470, copy 1" }).locator("input").uncheck();
    await page.getByRole("button", { name: /Confirm printed \(1\)/ }).click();
    await page.waitForTimeout(500);
    say("D2 confirm 1 printed", { hist: await hist(page), w: await warn(page), status: (await L.status(page)).jobStatus?.replace(/\n+/g, " | ").slice(0, 600) });
    await page.getByRole("button", { name: /Did not print \(1\)/ }).click();
    await page.waitForTimeout(500);
    say("D3 did not print 1", { hist: await hist(page), w: await warn(page) });
    await page.locator("#job-history summary").click();
    await page.waitForTimeout(400);
    say("D3 job history panel", await panel(page));
    await shot(page, "D3-history");
    // duplicate print: same queue again
    const html2 = await L.capturePrint(page);
    say("D4 print the same queue again", { doc: !!html2, hist: await hist(page), w: await warn(page) });
    await shot(page, "D4-duplicate");
    await page.getByRole("button", { name: /Confirm printed/ }).click().catch(() => {});
    await page.waitForTimeout(500);
    say("D5 after confirming second print", { hist: await hist(page), w: await warn(page), panel: await panel(page) });
    // reprint from history
    const reprintBtns = await page.evaluate(() => [...document.querySelectorAll("#job-history button")].map((b) => `${b.innerText.trim()}${b.disabled ? " [disabled:" + (b.title || "") + "]" : ""}`));
    say("D6 history buttons", reprintBtns);
    const rb = page.locator("#job-history button", { hasText: /Reprint|Print again/i }).first();
    if (await rb.count()) {
      await rb.click();
      await page.waitForTimeout(400);
      say("D6 reprint form", await page.evaluate(() => document.querySelector("#job-history")?.innerText.replace(/\n+/g, " | ").slice(0, 700)));
      const cb = page.locator("#job-history .imp-job input[type=checkbox]");
      const n = await cb.count();
      for (let i = 0; i < n; i++) await cb.nth(i).check().catch(() => {});
      const go0 = await page.evaluate(() => [...document.querySelectorAll("#job-history button")].filter((b) => /reprint|again/i.test(b.innerText)).map((b) => `${b.innerText.trim()}:${b.disabled}`));
      say("D6 reprint confirm without reason", go0);
      await page.getByLabel("Reason for the reprint").fill("Label damaged in audit test");
      await shot(page, "D6-reprint-form");
      await page.locator("#job-history button", { hasText: /reprint|again/i }).last().click();
      await page.waitForTimeout(600);
      say("D6 reprint started", { w: await warn(page), title: (await L.status(page)).queueTitle, notice: await page.evaluate(() => document.querySelector(".prt-queue")?.innerText.replace(/\n+/g, " | ").slice(0, 400)), preview: await page.evaluate(() => [...document.querySelectorAll(".prt-sheet [data-sku]")].map((n) => n.dataset.sku)) });
      await shot(page, "D6-reprint-ready");
      const html3 = await L.capturePrint(page);
      say("D6 reprint printed", { doc: !!html3, hist: await hist(page), w: await warn(page) });
    }
    say("D console", consoleMsgs);
    await context.close();
  }
  // ---------- E. errors ----------
  {
    const { page, context } = await L.openApp(browser, { port: PORT, queue: Q(), blockPopup: true });
    await page.click('[data-testid="primary-print-button"]');
    await page.waitForTimeout(1200);
    say("E1 popup blocked", { opens: await page.evaluate(() => window.__openCalls), hist: await hist(page), w: await warn(page), status: (await L.status(page)).jobStatus?.replace(/\n+/g, " | ").slice(0, 500) });
    await shot(page, "E1-popup-blocked");
    await context.close();
  }
  const cases = {
    "E2 empty queue": [],
    "E3 label with no SKU": [{ item: { id: "n1", sku: "", name: "No SKU item", category: "Camera" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr" } }],
    "E3b SKU of spaces": [{ item: { id: "n1", sku: "   ", name: "Blank SKU item", category: "Camera" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr" } }],
    "E3c item without sku field": [{ item: { id: "n1", name: "Undefined SKU item", category: "Camera" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr" } }],
    "E4 item deleted from Library (queue keeps its own copy)": [{ item: { id: "gone-1", sku: "GONE-01", name: "Deleted item", category: "Camera" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr" } }],
    "E5 unknown templateId": [{ item: { id: "u1", sku: "UNK-01", name: "Unknown template", category: "Camera" }, templateId: "zz9", qty: 1, options: { theme: "light", codeType: "qr" } }],
    "E6 qty 0": [{ item: { id: "u1", sku: "QTY0-01", name: "Qty zero", category: "Camera" }, templateId: "t3", qty: 0, options: { theme: "light", codeType: "qr" } }],
    "E7 qty 'abc'": [{ item: { id: "u1", sku: "QTYABC-01", name: "Qty abc", category: "Camera" }, templateId: "t3", qty: "abc", options: { theme: "light", codeType: "qr" } }],
    "E7b qty -5 / 2.7 / '3'": [
      { item: { id: "u1", sku: "QNEG-01", name: "Qty neg", category: "Camera" }, templateId: "t3", qty: -5, options: {} },
      { item: { id: "u2", sku: "QFRAC-01", name: "Qty frac", category: "Camera" }, templateId: "t3", qty: 2.7, options: {} },
      { item: { id: "u3", sku: "QSTR-01", name: "Qty str", category: "Camera" }, templateId: "t3", qty: "3", options: {} },
    ],
    "E8 entry without options": [{ item: { id: "u1", sku: "NOOPT-01", name: "No options", category: "Camera" }, templateId: "t3", qty: 1 }],
    "E9 entry without item": [{ templateId: "t3", qty: 1, options: {} }],
    "E10 null entry": [null],
    "E11 queue is not an array": { not: "an array" },
    "E12 unknown theme / codeType": [{ item: { id: "u1", sku: "ODD-01", name: "Odd options", category: "Camera" }, templateId: "t3", qty: 1, options: { theme: "pink", codeType: "datamatrix" } }],
  };
  for (const [name, queue] of Object.entries(cases)) {
    let res;
    try {
      const { page, context, consoleMsgs } = await L.openApp(browser, { port: PORT, queue });
      const st = await L.status(page);
      const rows = await page.evaluate(() => [...document.querySelectorAll('[data-testid="print-queue-row"]')].map((r) => r.innerText.replace(/\s+/g, " ").slice(0, 120)));
      const previewLabels = await page.evaluate(() => [...document.querySelectorAll(".prt-sheet [data-sku]")].map((n) => `${n.dataset.sku}@${n.dataset.templateId}`));
      let printed = null;
      if (!st.disabled) {
        const html = await L.capturePrint(page);
        if (html) {
          const a = await L.analyzeDoc(browser, html, { name: "r2-ui-err", savePdf: false });
          printed = a.sheets.flatMap((s) => s.labels).map((l) => ({ sku: l.sku, tid: l.templateId, size: `${l.wMm}x${l.hMm}`, text: l.text.slice(0, 60), qr: l.qr[0]?.decoded ?? null }));
        }
      }
      res = { button: st.button, disabled: st.disabled, reason: st.reason, status: (st.jobStatus || "").replace(/\n+/g, " | ").slice(0, 400), rows, previewLabels, printed, console: consoleMsgs.slice(0, 2), storedAfter: await page.evaluate(() => (localStorage.getItem("babin_sticker_queue") || "").slice(0, 160)) };
      await page.screenshot({ path: `${L.OUT}/r2-ui-${name.split(" ")[0]}.png` });
      await context.close();
    } catch (e) {
      res = { harnessError: String(e).slice(0, 300) };
    }
    say(name, res);
  }
  fs.writeFileSync(`${L.OUT}/r2-history-errors-${PORT}.json`, JSON.stringify(log, null, 1));
  await browser.close();
})().catch((e) => {
  console.log("SCRIPT ERROR", String(e).slice(0, 600));
  fs.writeFileSync(`${L.OUT}/r2-history-errors-${PORT}.json`, JSON.stringify(log, null, 1));
  process.exit(1);
});
