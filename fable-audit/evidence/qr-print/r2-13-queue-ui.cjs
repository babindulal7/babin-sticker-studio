// Print Queue behaviour through the UI of the built app. Logs what is observed; asserts nothing.
const L = require("./lib.cjs");
const fs = require("fs");
const PORT = Number(process.argv[2] || 4400);
const log = [];
const say = (k, v) => {
  log.push({ step: k, observed: v });
  console.log(`[${k}]`, typeof v === "string" ? v : JSON.stringify(v));
};
const Q = () => [
  { item: { id: "a1", sku: "CAM-FX3-01", name: "Sony FX3 Body", category: "Camera" }, templateId: "t3", qty: 2, copies: true, options: { theme: "light", codeType: "qr" } },
  { item: { id: "a2", sku: "LNS-2470", name: "Sigma 24-70", category: "Lens" }, templateId: "t2x", qty: 1, options: { theme: "light", codeType: "qr" } },
  { item: { id: "a3", sku: "BAT-VM-01", name: "V-Mount Battery", category: "Battery" }, templateId: "t2m", qty: 1, options: { theme: "light", codeType: "qr" } },
];
const rowInfo = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="print-queue-row"]')].map((r) => ({
      sku: r.querySelector('[data-testid="queue-asset-sku"]')?.textContent,
      qtyInput: r.querySelector(".prt-qty-input")?.value ?? null,
      qtyDisabled: r.querySelector(".prt-qty-input")?.disabled ?? null,
      buttons: [...r.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") || b.textContent.trim()).slice(0, 40) + (b.disabled ? " [disabled]" : "")),
      thumb: !!r.querySelector('[data-testid="queue-thumbnail"]'),
      checkbox: !!r.querySelector(".prt-check"),
      text: r.innerText.replace(/\s+/g, " ").slice(0, 160),
    }))
  );
const qErr = (page) => page.evaluate(() => document.querySelector(".prt-queue .ui-alert, .prt-queue [role=alert]")?.innerText || [...document.querySelectorAll(".prt-queue *")].find((n) => /Choose a valid|cannot|must|Select at least/i.test(n.textContent) && n.children.length === 0)?.textContent || null);
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("babin_sticker_queue") || "null"));
const shot = (page, n) => page.screenshot({ path: `${L.OUT}/r2-ui-${n}.png` });

(async () => {
  const browser = await L.launch();
  // ---------- A. queue editing ----------
  {
    const { page, context, consoleMsgs } = await L.openApp(browser, { port: PORT, queue: Q() });
    say("A0 initial rows", await rowInfo(page));
    await shot(page, "A0-initial");
    await page.getByRole("button", { name: "Increase quantity of Sony FX3 Body" }).click();
    await page.waitForTimeout(300);
    say("A1 plus button -> qty", (await rowInfo(page))[0].qtyInput + " | title: " + (await L.status(page)).queueTitle);
    const typed = async (val) => {
      const inp = page.locator(".prt-qty-input").first();
      await inp.fill(String(val)).catch((e) => say("A2 fill refused", `${val}: ${String(e).slice(0, 80)}`));
      await inp.press("Enter");
      await page.waitForTimeout(300);
      return { typed: val, shown: (await rowInfo(page))[0]?.qtyInput, stored: (await stored(page))[0]?.qty, error: await qErr(page), title: (await L.status(page)).queueTitle };
    };
    for (const v of [7, 0, -3, 2.5, 501, 500, "", 3]) say("A2 typed qty", await typed(v));
    await shot(page, "A2-typed");
    // minus down to removal
    await typed(1);
    await page.getByRole("button", { name: "Decrease quantity of Sony FX3 Body" }).click();
    await page.waitForTimeout(300);
    say("A3 minus at qty 1", { rows: (await rowInfo(page)).map((r) => r.sku), undo: await page.evaluate(() => document.querySelector(".prt-undo")?.innerText || null), dialog: await page.evaluate(() => !!document.querySelector('[role="dialog"]')) });
    await page.getByRole("button", { name: "Undo" }).click().catch(() => say("A3 undo", "no Undo button"));
    await page.waitForTimeout(300);
    say("A3 after undo", (await rowInfo(page)).map((r) => `${r.sku} x${r.qtyInput}`));
    await page.getByRole("button", { name: "Remove Sigma 24-70 from queue" }).click();
    await page.waitForTimeout(300);
    say("A4 remove (X)", { rows: (await rowInfo(page)).map((r) => r.sku), undo: await page.evaluate(() => document.querySelector(".prt-undo")?.innerText || null) });
    await page.waitForTimeout(6500);
    say("A4 undo after 6.5 s", await page.evaluate(() => document.querySelector(".prt-undo")?.innerText || "undo bar gone"));
    // numbering editor
    await page.getByRole("button", { name: "Numbering" }).first().click();
    await page.waitForTimeout(300);
    say("A5 numbering editor opened", await page.evaluate(() => { const n = [...document.querySelectorAll(".prt-numbering")].find((x) => /Number each unit/.test(x.innerText)); return n ? { text: n.innerText.replace(/\s+/g, " "), inputs: [...n.querySelectorAll("input")].map((i) => `${i.type}:${i.getAttribute("aria-label") || ""}:${i.type === "checkbox" ? i.checked : i.value}`) } : null; }));
    await shot(page, "A5-numbering-closed");
    await page.getByRole("button", { name: "Save numbering" }).click();
    await page.waitForTimeout(300);
    say("A5 save without ticking", { toast: await page.evaluate(() => [...document.querySelectorAll('[role="status"],[role="alert"]')].map((n) => n.innerText).filter((t) => /Numbering/i.test(t)).join(" | ")), seq: (await stored(page))[0]?.sequenceConfig });
    await page.getByRole("button", { name: "Numbering" }).first().click();
    await page.getByLabel("Number each unit").check();
    await page.getByLabel("Start number").fill("5");
    await page.getByLabel("Number padding").fill("3");
    await shot(page, "A5-numbering-open");
    await page.getByRole("button", { name: "Save numbering" }).click();
    await page.waitForTimeout(400);
    say("A5 numbering saved", { row: (await rowInfo(page))[0].text, stored: (await stored(page))[0], err: await qErr(page), status: (await L.status(page)).jobStatus?.replace(/\n+/g, " | ").slice(0, 500) });
    await page.locator(".prt-qty-input").first().fill("3");
    await page.locator(".prt-qty-input").first().press("Enter");
    await page.waitForTimeout(300);
    say("A5 numbered x3", { row: (await rowInfo(page))[0].text, preview: await page.evaluate(() => [...document.querySelectorAll(".prt-sheet [data-sku]")].map((n) => n.dataset.sku)) });
    // per-line style
    await page.getByRole("button", { name: /Edit this label: Sony FX3 Body/ }).click();
    await page.selectOption('[id^="lineTheme-"]', "warning");
    await page.waitForTimeout(400);
    say("A6 line style", { row: (await rowInfo(page))[0].text, themes: await page.evaluate(() => [...document.querySelectorAll(".prt-sheet [data-sku]")].map((n) => `${n.dataset.sku}:${n.dataset.theme}`)), stored: (await stored(page))[0].style, summary: await page.evaluate(() => document.querySelector('[data-testid="edited-lines-summary"]')?.innerText) });
    await shot(page, "A6-style");
    say("A console", consoleMsgs);
    await context.close();
  }
  // ---------- B. selection jobs ----------
  {
    const { page, context } = await L.openApp(browser, { port: PORT, queue: Q() });
    await page.getByLabel(/Select queue row LNS-2470/).check();
    await page.getByRole("button", { name: /Prepare selected rows \(1\)/ }).click();
    await page.waitForTimeout(500);
    say("B1 rows selection", { rows: await rowInfo(page), marker: await page.evaluate(() => document.querySelector('[data-testid="selection-job"]')?.innerText), st: await L.status(page), explain: await page.evaluate(() => [...document.querySelectorAll(".prt-mute")].map((n) => n.innerText).filter((t) => /select|queue/i.test(t))) });
    await shot(page, "B1-selection");
    const html = await L.capturePrint(page);
    const a = html ? await L.analyzeDoc(browser, html, { name: "r2-ui-selection", savePdf: false }) : null;
    say("B1 selection print doc", a ? a.sheets.flatMap((s) => s.labels).map((l) => `${l.sku}@${l.templateId}`) : "none");
    say("B1 after print (selection)", { st: await L.status(page), queueStored: (await stored(page)).map((q) => `${q.item.sku} x${q.qty}`) });
    await page.getByRole("button", { name: "Back to full queue" }).click();
    await page.waitForTimeout(400);
    say("B2 back to full queue", { rows: (await rowInfo(page)).map((r) => `${r.sku} x${r.qtyInput}`), st: (await L.status(page)).button, reason: (await L.status(page)).reason });
    await context.close();
  }
  {
    const { page, context } = await L.openApp(browser, { port: PORT, queue: Q() });
    await page.getByRole("button", { name: /Prepare labels on this page/ }).click();
    await page.waitForTimeout(400);
    say("B3 page selection", { marker: await page.evaluate(() => document.querySelector('[data-testid="selection-job"]')?.innerText), button: (await L.status(page)).button, rows: (await rowInfo(page)).map((r) => r.text) });
    await page.getByRole("button", { name: "Back to full queue" }).click();
    await page.locator("summary", { hasText: "Choose individual labels" }).click();
    const boxes = page.locator(".prt-subdisclosure .prt-check-line input");
    say("B4 individual label list", await page.evaluate(() => [...document.querySelectorAll(".prt-subdisclosure .prt-check-line")].map((n) => n.innerText.trim())));
    await boxes.nth(1).check();
    await page.getByRole("button", { name: /Prepare selected labels \(1\)/ }).click();
    await page.waitForTimeout(400);
    say("B4 label selection", { button: (await L.status(page)).button, rows: (await rowInfo(page)).map((r) => r.text) });
    await shot(page, "B4-label-selection");
    await context.close();
  }
  // ---------- C. clear queue, thumbnails, page navigation ----------
  {
    const big = Array.from({ length: 30 }, (_, i) => ({ item: { id: `n${i}`, sku: `CASE-${String(i + 1).padStart(3, "0")}`, name: `Flight case ${i + 1}`, category: "Case" }, templateId: "t4", qty: 1, options: { theme: "light", codeType: "qr" } }));
    const { page, context } = await L.openApp(browser, { port: PORT, queue: big });
    say("C1 thumbnails / pages", { rows: (await rowInfo(page)).length, thumbs: (await rowInfo(page)).filter((r) => r.thumb).length, pager: await page.evaluate(() => document.querySelector(".prt-pager-text")?.innerText), sheetThumbs: await page.evaluate(() => document.querySelectorAll(".prt-previewbar button[aria-label*='heet'], .prt-previewbar [data-testid*='thumb']").length), button: (await L.status(page)).button });
    const pageSkus = () => page.evaluate(() => [...document.querySelectorAll(".prt-sheet [data-sku]")].map((n) => n.dataset.sku));
    const p1 = await pageSkus();
    await page.getByRole("button", { name: "Next page" }).click();
    await page.waitForTimeout(300);
    const p2 = await pageSkus();
    say("C2 next page", { pager: await page.evaluate(() => document.querySelector(".prt-pager-text")?.innerText), page1: p1.length, page2: p2.length, overlap: p1.filter((s) => p2.includes(s)).length });
    await page.selectOption('select[aria-label="Go to preview page"]', "2");
    await page.waitForTimeout(300);
    const p3 = await pageSkus();
    say("C2 go to page 3", { pager: await page.evaluate(() => document.querySelector(".prt-pager-text")?.innerText), labels: p3.length, nextDisabled: await page.getByRole("button", { name: "Next page" }).isDisabled() });
    await shot(page, "C2-page3");
    await page.getByRole("button", { name: "Queue actions" }).click();
    await page.getByRole("menuitem", { name: /Clear queue/ }).click();
    await page.waitForTimeout(300);
    say("C3 clear queue dialog", await page.evaluate(() => document.querySelector('[role="dialog"],[role="alertdialog"]')?.innerText?.replace(/\s+/g, " ") || "NO DIALOG"));
    await shot(page, "C3-clear-dialog");
    await page.getByRole("button", { name: "Keep queue" }).click();
    say("C3 keep", (await stored(page)).length);
    await page.getByRole("button", { name: "Queue actions" }).click();
    await page.getByRole("menuitem", { name: /Clear queue/ }).click();
    await page.getByRole("button", { name: "Clear queue" }).last().click();
    await page.waitForTimeout(400);
    say("C3 cleared", { stored: (await stored(page)).length, st: await L.status(page), undo: await page.evaluate(() => document.querySelector(".prt-undo")?.innerText || "no undo offered") });
    await shot(page, "C3-empty");
    await context.close();
  }
  fs.writeFileSync(`${L.OUT}/r2-queue-ui-${PORT}.json`, JSON.stringify(log, null, 1));
  await browser.close();
})().catch((e) => {
  console.log("SCRIPT ERROR", String(e).slice(0, 600));
  fs.writeFileSync(`${L.OUT}/r2-queue-ui-${PORT}.json`, JSON.stringify(log, null, 1));
  process.exit(1);
});
