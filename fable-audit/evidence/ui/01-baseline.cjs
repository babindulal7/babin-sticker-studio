// Baseline: every page at 1440x900 light, with metrics, nav inventory and interactive element names.
const fs = require("fs");
const path = require("path");
const { launch, open, shot, metrics, OUT } = require("./lib.cjs");

(async () => {
  const browser = await launch();
  const { page, errors } = await open(browser, { dsf: 2 });
  const result = {};
  result.nav = await page.evaluate(() =>
    [...document.querySelectorAll(".app-side button")].map((b) => ({
      label: b.getAttribute("aria-label"),
      title: b.title,
      cls: b.className,
      current: b.getAttribute("aria-current"),
      visible: getComputedStyle(b).display !== "none",
      rect: (({ width, height }) => ({ w: Math.round(width), h: Math.round(height) }))(b.getBoundingClientRect()),
    }))
  );
  const pages = ["Library", "Designer", "Print Queue", "Job history", "Verify", "Import", "Production"];
  for (const name of pages) {
    await page.locator(".app-nav").getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(500);
    const slug = name.toLowerCase().replace(/\s+/g, "-");
    await shot(page, `base-1440-light-${slug}.png`);
    result[slug] = {
      metrics: await metrics(page),
      title: await page.locator("#page-title").innerText(),
      subtitle: await page.locator(".app-subtitle").innerText().catch(() => null),
      activeEl: await page.evaluate(() => {
        const a = document.activeElement;
        return a ? `${a.tagName}#${a.id}.${a.className}` : null;
      }),
      current: await page.evaluate(() => [...document.querySelectorAll('[aria-current="page"]')].map((e) => e.getAttribute("aria-label"))),
      headings: await page.evaluate(() => [...document.querySelectorAll("h1,h2,h3")].filter((h) => h.getBoundingClientRect().width > 0).map((h) => `${h.tagName}:${h.innerText.trim().slice(0, 60)}`)),
      buttons: await page.evaluate(() =>
        [...document.querySelectorAll(".app-main button, .app-main [role=tab], .app-main select, .app-main input, .app-main a")]
          .filter((b) => b.getBoundingClientRect().width > 0)
          .map((b) => {
            const r = b.getBoundingClientRect();
            return `${b.tagName.toLowerCase()}[${b.getAttribute("role") || b.type || ""}] "${(b.getAttribute("aria-label") || b.innerText || b.placeholder || b.title || "").trim().replace(/\s+/g, " ").slice(0, 50)}" ${Math.round(r.width)}x${Math.round(r.height)} @${Math.round(r.x)},${Math.round(r.y)}`;
          })
      ),
    };
  }
  result.errors = errors;
  fs.writeFileSync(path.join(OUT, "01-baseline.json"), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1).slice(0, 30000));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
