// Capture synthetic before/after evidence only. Does not invoke native printing or touch user data.
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const [beforeRoot, outputRoot] = process.argv.slice(2);
if (!beforeRoot || !outputRoot) throw new Error("Expected baseline worktree and output directory.");
const out = resolve(outputRoot);
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const records = [];
const widths = [375, 820, 1024, 1440];
const pages = ["Library", "Designer", "Print Queue", "Production", "Import", "Job history", "Verify"];

async function navigate(page, name) {
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const button = nav.getByRole("button", { name, exact: true });
  if (await button.isVisible()) {
    await button.click();
  } else {
    await nav.getByRole("button", { name: "More" }).click();
    await page.getByRole("dialog", { name: "More" }).getByRole("button", { name, exact: true }).click();
  }
}

async function capture(page, build, width, theme, name) {
  await page.evaluate(() => document.fonts.ready);
  const file = [build, width, theme, name.toLowerCase().replaceAll(" ", "-")].join("-") + ".png";
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  await page.screenshot({ path: resolve(out, file), animations: "disabled" });
  records.push({ build, width, theme, page: name, file, fits });
  if (!fits) throw new Error("Page overflow: " + file);
}

async function captureBuild(build, root, port) {
  const server = await preview({
    root,
    preview: { host: "127.0.0.1", port, strictPort: true, open: false },
  });
  try {
    for (const width of widths) {
      for (const theme of ["light", "dark"]) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        try {
          const page = await context.newPage();
          await page.goto("http://127.0.0.1:" + port);
          await page.getByText("CAM-FX3-01").first().waitFor({ state: "visible" });
          await page
            .locator("tr", { hasText: "CAM-FX3-01" })
            .getByRole("button", { name: /Design/ })
            .click();
          await page.getByTestId("designer-controls").waitFor({ state: "visible" });
          await page.getByRole("button", { name: "Add 1 to Print Queue", exact: true }).click();
          if (theme === "dark") await page.getByRole("button", { name: "Switch to dark mode" }).click();
          await page.setViewportSize({ width, height: 900 });
          for (const name of pages) {
            await navigate(page, name);
            await capture(page, build, width, theme, name);
          }
          await page.getByRole("button", { name: "App Settings & Branding" }).click();
          await page.getByRole("dialog", { name: "App & Sticker Settings" }).waitFor({ state: "visible" });
          await capture(page, build, width, theme, "Settings");
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await new Promise((done) => server.httpServer.close(done));
  }
}

try {
  await captureBuild("before", resolve(beforeRoot), 43181);
  await captureBuild("after", process.cwd(), 43182);
} finally {
  await browser.close();
  await writeFile(resolve(out, "capture-report.json"), JSON.stringify(records, null, 2) + "\n");
}
if (records.length !== 128) throw new Error("Incomplete screenshot matrix: " + records.length);
