// Capture synthetic before/after evidence only. Does not invoke native printing or touch user data.
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { execSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const [beforeRoot, outputRoot, argBaselineSha, argCandidateSha] = process.argv.slice(2);
if (!beforeRoot || !outputRoot) throw new Error("Expected baseline worktree and output directory.");
const out = resolve(outputRoot);
await mkdir(out, { recursive: true });

function gitSha(cwd) {
  try {
    return execSync("git rev-parse HEAD", { cwd, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

const baselineSha = argBaselineSha || gitSha(resolve(beforeRoot));
const candidateSha = argCandidateSha || gitSha(process.cwd());

const browser = await chromium.launch();
const records = [];
const widths = [375, 820, 1280, 1440];
const pages = ["Library", "Designer", "Print Queue", "Production", "Import", "Job history", "Verify"];

// The baseline build can have the older menu, with more entries and a phone More sheet. In the current menu, Import
// is a button on the Library page, and Job history and Verify are tabs of Print Queue.
const INSIDE = {
  Import: (page) => [
    "Library",
    page.getByTestId("library-content").getByRole("button", { name: "Import", exact: true }),
  ],
  "Job history": (page) => ["Print Queue", page.getByRole("tab", { name: "Job history", exact: true })],
  Verify: (page) => ["Print Queue", page.getByRole("tab", { name: "Verify", exact: true })],
};

async function navigate(page, name) {
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const button = nav.getByRole("button", { name, exact: true });
  const more = nav.getByRole("button", { name: "More" });
  if (await button.isVisible()) {
    await button.click();
  } else if (await more.isVisible()) {
    await more.click();
    await page.getByRole("dialog", { name: "More" }).getByRole("button", { name, exact: true }).click();
  } else {
    const [parent, entry] = INSIDE[name](page);
    await nav.getByRole("button", { name: parent, exact: true }).click();
    await entry.click();
  }
}

async function capture(page, build, width, theme, name) {
  await page.evaluate(() => document.fonts.ready);
  // Lazily loaded pages show a "Loading…" fallback until their chunk arrives; wait for it to clear so the screenshot
  // shows the page, not the fallback.
  await page
    .getByText(/^Loading/)
    .first()
    .waitFor({ state: "detached", timeout: 15000 })
    .catch(() => {});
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
            if (name === "Library") {
              // Capture Library filters toggled state (expanded <-> collapsed)
              const hideFilters = page.getByRole("button", { name: "Hide filters", exact: true });
              const showFilters = page.getByRole("button", { name: "Show filters", exact: true });
              if (await hideFilters.isVisible()) {
                await hideFilters.click();
                await capture(page, build, width, theme, "Library filters collapsed");
                await page.getByRole("button", { name: "Show filters", exact: true }).click();
              } else if (await showFilters.isVisible()) {
                await showFilters.click();
                await capture(page, build, width, theme, "Library filters expanded");
                await page.getByRole("button", { name: "Hide filters", exact: true }).click();
              }
              // Capture desktop sidebar collapsed state at desktop widths
              if (width >= 1280) {
                const collapseNav = page.getByRole("button", { name: "Collapse sidebar", exact: true });
                if (await collapseNav.isVisible()) {
                  await collapseNav.click();
                  await capture(page, build, width, theme, "Library sidebar collapsed");
                  await page.getByRole("button", { name: "Expand sidebar", exact: true }).click();
                }
              }
            }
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
  await writeFile(
    resolve(out, "capture-report.json"),
    JSON.stringify(
      {
        baselineSha,
        candidateSha,
        widths,
        totalScreenshots: records.length,
        records,
      },
      null,
      2
    ) + "\n"
  );
}
if (records.length < 128) throw new Error("Incomplete screenshot matrix: " + records.length);
