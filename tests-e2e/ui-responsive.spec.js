// Responsive acceptance matrix for the eight main surfaces (PR #64, Skin design transfer).
//
// Each surface is measured at 13 widths (320 to 1920 px) in light and dark theme, in a 1280 x 600 landscape window,
// and at 200 percent zoom: a 640 device px wide window, which lays out at 320 CSS px with a device scale factor of 2.
// The 767/768 and 1279/1280 band boundaries are also checked on the shell. Every measured state checks:
//   1. no page-wide horizontal scroll: document.documentElement.scrollWidth <= window.innerWidth;
//   2. the surface's primary action is fully inside the viewport and not clipped by a scroll container, reachable (no
//      other element covers its centre), and visible without the user scrolling the page;
//   3. every visible control is at least 44 px on its shorter side (43.5 px with rounding tolerance, as ui-shell.spec.js
//      does). Exempt, as the existing ui specs exempt them: controls marked data-hit-exempt, the production canvas
//      elements (.prod-canvas-el), the skip link, and native checkboxes and radios in table cells at 1280 px and wider
//      (the library and import specs do not measure checkboxes). A checkbox or radio inside a label is measured by label;
//   4. no text is cut off by a box that hides overflow, no visible text is covered by another element, and no two
//      visible controls overlap. Text scrolled out of a scroll container is not visible and is not counted. Print
//      artwork (SVG text) is out of scope, and text truncated with an ellipsis is intentional.
// Each defect is one soft assertion that names the surface, width, theme, selector and measured value. The spec is
// expected to fail while a state still has a defect. Nothing is skipped, marked fixme or weakened.

import { test, expect } from "@playwright/test";

test.describe.configure({ mode: "parallel" });

const SKU = "CAM-FX3-01";
// The sample item from the Print Queue spec. The print, job history and verify screens need a queue to show.
const SEEDED_QUEUE = [
  {
    item: { id: "demo-1", sku: SKU, name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" },
    templateId: "t3",
    qty: 2,
  },
];

// Phone, tablet and desktop widths, with a realistic height for each. 767/768 and 1279/1280 are the band boundaries.
const WIDTHS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 767, height: 1024 },
  { width: 768, height: 1024 },
  { width: 820, height: 1180 },
  { width: 834, height: 1194 },
  { width: 1024, height: 768 },
  { width: 1279, height: 800 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const LANDSCAPE = { width: 1280, height: 600 };
const ZOOM_200 = { width: 320, height: 568 };
const THEMES = ["light", "dark"];

// Each surface names its primary action. Job history has no verb of its own, so its primary is the print page's
// fixed print button, which lives on the same page and must stay reachable.
const SURFACES = [
  {
    id: "library",
    title: "Library",
    owner: "library (SX-03)",
    root: ".app",
    primaryName: "Add item",
    open: async () => {},
    primary: (page) => page.getByTestId("add-item"),
  },
  {
    id: "designer",
    title: "Designer",
    owner: "designer (SX-04)",
    root: ".app",
    primaryName: "Add 1 to Print Queue",
    open: (page) => openDesignerFromLibrary(page),
    primary: (page) => page.getByRole("button", { name: "Add 1 to Print Queue", exact: true }),
  },
  {
    id: "print",
    title: "Print Queue",
    owner: "print (SX-05)",
    root: ".app",
    seedQueue: true,
    primaryName: "Print N Stickers",
    open: (page) => goTo(page, "Print Queue"),
    primary: (page) => page.getByTestId("primary-print-button"),
  },
  {
    id: "production",
    title: "Production",
    owner: "production (SX-06)",
    root: ".app",
    primaryName: "Open print queue & job history",
    open: (page) => goTo(page, "Production"),
    primary: (page) => page.getByRole("button", { name: "Open print queue & job history", exact: true }),
  },
  {
    id: "import",
    title: "Import",
    owner: "shell (SX-07 has no lane in this run's list)",
    root: ".app",
    primaryName: "Choose file",
    open: (page) => openImportFromLibrary(page),
    primary: (page) => page.getByRole("button", { name: "Choose file", exact: true }),
  },
  {
    id: "job-history",
    title: "Job history",
    owner: "print (PrintView disclosure, SX-05) and production (JobHistoryPanel, SX-06)",
    root: ".app",
    seedQueue: true,
    primaryName: "Print N Stickers (print page; Job history has no primary of its own)",
    open: async (page) => {
      await openPrintTab(page, "Job history");
      await expect(page.locator("#job-history")).toBeVisible();
    },
    primary: (page) => page.getByTestId("primary-print-button"),
  },
  {
    id: "verify",
    title: "Verify",
    owner: "print (PrintView disclosure, SX-05) and production (ScanCheck, SX-06)",
    root: ".app",
    seedQueue: true,
    primaryName: "Record",
    open: async (page) => {
      await openPrintTab(page, "Verify");
      await expect(page.locator("#scan-check")).toBeVisible();
    },
    primary: (page) => page.locator("#scan-check").getByRole("button", { name: "Record", exact: true }),
  },
  {
    id: "settings",
    title: "Settings",
    owner: "shell (SX-07 has no lane in this run's list)",
    root: "[role='dialog']",
    primaryName: "Close (settings footer)",
    open: async (page) => {
      await page.getByRole("button", { name: "App Settings & Branding" }).click();
      await expect(page.getByRole("dialog", { name: "App & Sticker Settings" })).toBeVisible();
    },
    primary: (page) =>
      page.getByRole("dialog", { name: "App & Sticker Settings" }).getByRole("button", { name: "Close", exact: true }),
  },
];

// Opens the Designer for the sample item. The table row offers a Design button on wide layouts; elsewhere the row's
// checkbox feeds the selection bar's "Design 1 selected" action.
async function openDesignerFromLibrary(page) {
  const row = page.locator("tr, .lib-card").filter({ hasText: SKU }).first();
  const design = row.getByRole("button", { name: "Design", exact: true }).first();
  if (await design.isVisible()) {
    await design.click();
  } else {
    await row.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: /^Design 1 selected$/ }).click();
  }
  await expect(page.getByTestId("designer-controls")).toBeVisible();
}

// Opens a destination by its navigation name. The phone bar shows the same four destinations as the sidebar.
async function goTo(page, name) {
  await page.locator("nav").getByRole("button", { name, exact: true }).click();
}

// Opens one of the Print Queue tabs: the page first, then the tab.
async function openPrintTab(page, name) {
  await goTo(page, "Print Queue");
  await page.getByRole("tab", { name, exact: true }).click();
}

// Import is an action on the Library page, not a destination.
async function openImportFromLibrary(page) {
  await goTo(page, "Library");
  await page.getByRole("button", { name: "Import", exact: true }).click();
}

// Runs in the page (addInitScript): seeds one queue entry in browser storage before the app reads it.
function seedQueue(entries) {
  window.localStorage.setItem("babin_sticker_queue", JSON.stringify(entries));
}

// Lets the layout settle: fonts loaded, two animation frames drawn, and the primary action's box unchanged.
async function settle(page, primary) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
      })
  );
  let previous = "";
  for (let i = 0; i < 8; i += 1) {
    const current = JSON.stringify(await primary.boundingBox().catch(() => null));
    if (current === previous) return;
    previous = current;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

// Runs in the page on the primary action element. Reports its box, whether all of it is inside the viewport and not
// cut off by a scroll container, and whether it is the topmost element at its centre.
function primaryBox(el) {
  const round = (n) => Math.round(n * 10) / 10;
  const r = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // The part of the box that every overflow-clipping ancestor leaves visible (hidden, clip, auto or scroll).
  let vis = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.overflowX === "visible" && s.overflowY === "visible") continue;
    const c = n.getBoundingClientRect();
    vis = {
      left: Math.max(vis.left, c.left),
      top: Math.max(vis.top, c.top),
      right: Math.min(vis.right, c.right),
      bottom: Math.min(vis.bottom, c.bottom),
    };
  }
  const fullyVisible =
    Math.abs(vis.left - r.left) < 0.5 &&
    Math.abs(vis.top - r.top) < 0.5 &&
    Math.abs(vis.right - r.right) < 0.5 &&
    Math.abs(vis.bottom - r.bottom) < 0.5;
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const hit = cx >= 0 && cy >= 0 && cx < vw && cy < vh ? document.elementFromPoint(cx, cy) : null;
  const reachable = Boolean(hit) && (hit === el || el.contains(hit));
  const describe = (node) => {
    if (!node) return null;
    const cls = node.getAttribute("class") || "";
    return `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ""}${cls ? `.${cls.split(" ").filter(Boolean).slice(0, 2).join(".")}` : ""}`;
  };
  return {
    found: 1,
    disabled: el.disabled === true,
    left: round(r.left),
    top: round(r.top),
    right: round(r.right),
    bottom: round(r.bottom),
    width: round(r.width),
    height: round(r.height),
    shortSide: round(Math.min(r.width, r.height)),
    viewport: `${vw}x${vh}`,
    inViewport:
      r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh && fullyVisible,
    clippedByAncestor: !fullyVisible,
    reachable,
    coveredBy: reachable ? null : describe(hit),
    pageScrollY: window.scrollY,
  };
}

// Runs in the page. Measures the controls, the text and the overlaps under the given root, and returns every defect.
function auditPage({ root }) {
  const MIN_TARGET = 43.5; // 44 px with the half-pixel rounding tolerance that ui-shell.spec.js uses
  const CONTROLS =
    "button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], " +
    "[role=checkbox], [role=radio], [role=switch], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], " +
    "[role=option], [role=slider], [role=spinbutton], [role=textbox], [role=combobox]";
  const round = (n) => Math.round(n * 10) / 10;
  const short = (text) =>
    String(text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);
  const selectorOf = (el) => {
    const parts = [];
    for (let n = el, depth = 0; n && n.nodeType === 1 && depth < 4; n = n.parentElement, depth += 1) {
      let part = n.tagName.toLowerCase();
      if (n.id) part += `#${n.id}`;
      else if (n.classList.length) part += `.${Array.from(n.classList).slice(0, 2).join(".")}`;
      parts.unshift(part);
    }
    return parts.join(" > ");
  };
  const labelOf = (el) =>
    short(el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || el.value || el.tagName);
  const inSrOnly = (el) => Boolean(el.closest(".sr-only"));
  // Hidden by display, visibility or opacity on the element or on any ancestor.
  const hiddenStyle = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === "none" || s.visibility === "hidden" || s.visibility === "collapse") return true;
      if (Number(s.opacity) === 0) return true;
    }
    return false;
  };
  const isBoxInput = (el) => el.matches("input[type=checkbox], input[type=radio]");
  const intersect = (a, b) => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  });
  // The part of a box that every overflow-clipping ancestor, starting at `start`, leaves visible.
  const visibleBox = (start, box) => {
    let vis = { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
    for (let n = start; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      vis = intersect(vis, n.getBoundingClientRect());
    }
    return vis;
  };
  const sizeOf = (b) => `${round(b.right - b.left)}x${round(b.bottom - b.top)}`;

  const rootNodes = Array.from(document.querySelectorAll(root));
  const controls = new Set();
  for (const scope of rootNodes) scope.querySelectorAll(CONTROLS).forEach((el) => controls.add(el));

  // Touch targets, and the visible boxes kept for the overlap test.
  const touch = [];
  const measured = [];
  const exempt = { dataHitExempt: 0, productionCanvas: 0, skipLink: 0, denseTableCheckbox: 0 };
  for (const el of controls) {
    if (el.classList.contains("skip-link")) {
      exempt.skipLink += 1;
      continue;
    }
    if (inSrOnly(el) || hiddenStyle(el) || el.getClientRects().length === 0) continue;
    let box = el.getBoundingClientRect();
    if (box.width <= 1 && box.height <= 1) continue; // a visually hidden native control
    if (el.hasAttribute("data-hit-exempt")) {
      exempt.dataHitExempt += 1;
      continue;
    }
    if (el.classList.contains("prod-canvas-el")) {
      exempt.productionCanvas += 1;
      continue;
    }
    if (isBoxInput(el)) {
      if (el.closest("td, th") && window.innerWidth >= 1280) {
        exempt.denseTableCheckbox += 1;
        continue;
      }
      const label = el.closest("label");
      if (label) box = label.getBoundingClientRect();
    }
    measured.push({ el, box, vis: visibleBox(el.parentElement, box) });
    if (Math.min(box.width, box.height) < MIN_TARGET) {
      touch.push({
        check: "touch-target",
        label: labelOf(el),
        selector: selectorOf(el),
        measured: `${round(box.width)}x${round(box.height)}`,
      });
    }
  }

  // Text. Hidden or clipped overflow cuts text off for good, so it is reported. Scroll containers only hide text until
  // the user scrolls, so they limit what counts as visible (and so as covered) but are not reported.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clipped = [];
  const covered = [];
  const inkContext = document.createElement("canvas").getContext("2d");

  // Range rectangles include the full font ascent and descent, not just the painted letters.
  // The compact, preformatted sticker SKU deliberately uses a tight line pitch. Measure the
  // actual glyph height for that text only; retain the full range width and every ancestor clip.
  function skuInkBox(parent, value, lines, index, box) {
    const style = getComputedStyle(parent);
    if (!inkContext || !style.fontFamily.includes("BR Atkinson") || parent.style.whiteSpace !== "pre") return box;
    const parts = value.split("\n");
    if (parts.length !== lines.length || !parts[index]?.trim()) return box;
    inkContext.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if ("fontKerning" in inkContext) inkContext.fontKerning = style.fontKerning;
    const metrics = inkContext.measureText(parts[index]);
    const ascent = metrics.fontBoundingBoxAscent;
    const descent = metrics.fontBoundingBoxDescent;
    const inkAscent = metrics.actualBoundingBoxAscent;
    const inkDescent = metrics.actualBoundingBoxDescent;
    if (
      ![ascent, descent, inkAscent, inkDescent].every(Number.isFinite) ||
      ascent + descent <= 0 ||
      inkAscent + inkDescent <= 0 ||
      inkAscent > ascent ||
      inkDescent > descent
    ) {
      return box;
    }
    const scaleY = (box.bottom - box.top) / (ascent + descent);
    const baseline = box.top + ascent * scaleY;
    return { ...box, top: baseline - inkAscent * scaleY, bottom: baseline + inkDescent * scaleY };
  }

  // A locked outer frame may surround a genuinely scrollable panel (e.g. a modal).
  // Only forgive an outer clip on an axis if a real intermediate scrollport has enough
  // remaining scroll range to bring the complete line inside both its viewport and that frame.
  function recoverable(box, clip, scrollports, axis) {
    const vertical = axis === "y";
    const start = vertical ? "top" : "left";
    const end = vertical ? "bottom" : "right";
    return scrollports.some(({ el, rect, style }) => {
      const overflow = vertical ? style.overflowY : style.overflowX;
      if (overflow !== "auto" && overflow !== "scroll") return false;
      const current = vertical ? el.scrollTop : el.scrollLeft;
      const maximum = vertical ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
      if (maximum <= 1 || current < 0) return false;
      const low = Math.max(rect[start], clip[start]);
      const high = Math.min(rect[end], clip[end]);
      if (high - low < box[end] - box[start]) return false;
      const minDelta = Math.max(box[end] - high, -current);
      const maxDelta = Math.min(box[start] - low, maximum - current);
      return minDelta <= maxDelta + 0.5;
    });
  }
  for (const scope of rootNodes) {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || !node.nodeValue.trim()) continue;
      if (parent.closest("script, style, noscript, option, textarea, select, svg")) continue;
      if (inSrOnly(parent) || hiddenStyle(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const lines = Array.from(range.getClientRects()).filter((q) => q.width > 0.5 && q.height > 0.5);
      if (lines.length === 0) continue;
      const hardClips = [];
      const scrollports = [];
      let truncates = getComputedStyle(parent).textOverflow === "ellipsis";
      for (let n = parent; n && n !== document.documentElement; n = n.parentElement) {
        const s = getComputedStyle(n);
        const rect = n.getBoundingClientRect();
        const hardX = s.overflowX === "hidden" || s.overflowX === "clip";
        const hardY = s.overflowY === "hidden" || s.overflowY === "clip";
        if (hardX || hardY) {
          hardClips.push({ rect, hardX, hardY, scrollports: [...scrollports] });
          if (s.textOverflow === "ellipsis") truncates = true;
        }
        if (["auto", "scroll"].includes(s.overflowX) || ["auto", "scroll"].includes(s.overflowY)) {
          scrollports.push({ el: n, rect, style: s });
        }
      }
      let reportedClip = false;
      let reportedCover = false;
      for (const [index, line] of lines.entries()) {
        const lineBox = { left: line.left, top: line.top, right: line.right, bottom: line.bottom };
        const inkBox = skuInkBox(parent, node.nodeValue, lines, index, lineBox);
        const cut = hardClips.reduce((b, { rect, hardX, hardY, scrollports }) => {
          const x = hardX && !recoverable(inkBox, rect, scrollports, "x");
          const y = hardY && !recoverable(inkBox, rect, scrollports, "y");
          return {
            left: x ? Math.max(b.left, rect.left) : b.left,
            right: x ? Math.min(b.right, rect.right) : b.right,
            top: y ? Math.max(b.top, rect.top) : b.top,
            bottom: y ? Math.min(b.bottom, rect.bottom) : b.bottom,
          };
        }, inkBox);
        if (cut.right <= cut.left || cut.bottom <= cut.top) continue; // hidden away by a clipping box
        const cutW = cut.right - cut.left;
        const cutH = cut.bottom - cut.top;
        const inkW = inkBox.right - inkBox.left;
        const inkH = inkBox.bottom - inkBox.top;
        if (!reportedClip && !truncates && (cutW < inkW - 1.5 || cutH < inkH - 1.5)) {
          reportedClip = true;
          clipped.push({
            check: "clipped-text",
            label: short(node.nodeValue),
            selector: selectorOf(parent),
            measured: `visible ${round(cutW)}x${round(cutH)} of ${round(inkW)}x${round(inkH)}`,
          });
        }
        if (reportedCover) continue;
        const vis = visibleBox(parent, lineBox);
        if (vis.right - vis.left < 2 || vis.bottom - vis.top < 2) continue; // scrolled out of view or too small
        const cx = (vis.left + vis.right) / 2;
        const cy = (vis.top + vis.bottom) / 2;
        if (cx < 0 || cy < 0 || cx >= vw || cy >= vh) continue;
        const top = document
          .elementsFromPoint(cx, cy)
          .find((e) => !inSrOnly(e) && Number(getComputedStyle(e).opacity) > 0);
        if (!top || top === parent || parent.contains(top) || top.contains(parent)) continue;
        reportedCover = true;
        covered.push({
          check: "text-covered",
          label: short(node.nodeValue),
          selector: selectorOf(parent),
          coveredBy: selectorOf(top),
          measured: `visible text ${sizeOf(vis)} centre ${round(cx)},${round(cy)}`,
        });
      }
    }
  }

  // Two visible controls whose boxes overlap, neither containing the other. Checkboxes and radios are skipped: custom
  // styling may place a native input over its own visual.
  const overlapping = [];
  const boxes = measured.filter(({ el }) => !isBoxInput(el));
  for (let i = 0; i < boxes.length; i += 1) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length; j += 1) {
      const b = boxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.vis.right, b.vis.right) - Math.max(a.vis.left, b.vis.left);
      const h = Math.min(a.vis.bottom, b.vis.bottom) - Math.max(a.vis.top, b.vis.top);
      if (w > 2 && h > 2) {
        overlapping.push({
          check: "control-overlap",
          label: `${labelOf(a.el)} / ${labelOf(b.el)}`,
          selector: selectorOf(a.el),
          coveredBy: selectorOf(b.el),
          measured: `overlap ${round(w)}x${round(h)}`,
        });
      }
    }
  }

  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    controlCount: measured.length,
    touch,
    clipped,
    covered,
    overlapping,
    exempt,
  };
}

// One measured state: a surface at one viewport and theme. Every defect becomes a soft assertion and a UIRESP log line.
async function checkState(page, surface, state) {
  const tag = `${surface.title} | ${state.mode} ${state.width}x${state.height} | ${state.theme}`;
  if (surface.seedQueue) await page.addInitScript(seedQueue, SEEDED_QUEUE);
  await page.setViewportSize({ width: state.width, height: state.height });
  await page.goto("/");
  await expect(page.getByText(SKU).first()).toBeVisible();
  if (state.theme === "dark") await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", state.theme);

  let openError = "";
  try {
    await surface.open(page);
  } catch (error) {
    openError = String(error.message).split("\n")[0];
  }

  const primary = surface.primary(page);
  // Lazily loaded views mount after navigation, so wait for the primary action before measuring. If it never
  // appears, the soft assertions below still fail and report what was measured.
  await primary.waitFor({ state: "attached", timeout: 10_000 }).catch(() => {});
  const found = await primary.count();
  if (found === 1) await settle(page, primary);
  const audit = await page.evaluate(auditPage, { root: surface.root });
  const primaryState =
    found === 1 ? await primary.evaluate(primaryBox) : { found, inViewport: false, reachable: false };
  const primaryOk = Boolean(primaryState.inViewport && primaryState.reachable);

  expect
    .soft(
      audit.scrollWidth,
      `${tag}: page-wide horizontal scroll, documentElement.scrollWidth must be <= window.innerWidth (${audit.innerWidth})`
    )
    .toBeLessThanOrEqual(audit.innerWidth);
  expect
    .soft(
      primaryOk,
      `${tag}: primary action "${surface.primaryName}" must be fully inside the viewport and not covered. ` +
        `Measured ${JSON.stringify(primaryState)}${openError ? ` Open failed: ${openError}` : ""}`
    )
    .toBe(true);
  expect
    .soft(
      audit.touch.slice(0, 25),
      `${tag}: ${audit.touch.length} control(s) below 44 px on the shorter side, of ${audit.controlCount} measured`
    )
    .toEqual([]);
  expect.soft(audit.clipped.slice(0, 25), `${tag}: ${audit.clipped.length} clipped text run(s)`).toEqual([]);
  expect
    .soft(audit.covered.slice(0, 25), `${tag}: ${audit.covered.length} text run(s) covered by another element`)
    .toEqual([]);
  expect
    .soft(audit.overlapping.slice(0, 25), `${tag}: ${audit.overlapping.length} overlapping control pair(s)`)
    .toEqual([]);

  console.log(
    "UIRESP " +
      JSON.stringify({
        tag,
        surface: surface.id,
        owner: surface.owner,
        mode: state.mode,
        width: state.width,
        height: state.height,
        theme: state.theme,
        openError,
        scrollWidth: audit.scrollWidth,
        innerWidth: audit.innerWidth,
        primary: { ok: primaryOk, ...primaryState },
        controls: audit.controlCount,
        touch: audit.touch,
        clipped: audit.clipped,
        covered: audit.covered,
        overlapping: audit.overlapping,
        exempt: audit.exempt,
      })
  );
}

test.use({ reducedMotion: "reduce" });
test.setTimeout(120_000);

// Positive and negative controls for the audit itself. Keep the full responsive matrix and its
// assertions unchanged: genuine clipped text must still fail, including the sticker SKU.
test("clipping audit distinguishes glyph ink and reachable scrolling from real clipping", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await document.fonts.load('800 40px "BR Atkinson"');
    const fixture = document.createElement("div");
    fixture.id = "clip-audit-fixture";
    fixture.style.cssText = "position:fixed;inset:0;background:white;color:black;z-index:9999;padding:12px";
    fixture.innerHTML = `
      <div style="font-family:'BR Atkinson',Arial,sans-serif;font-size:40px;font-weight:800;line-height:1.05;white-space:pre;overflow:hidden;width:400px">SKU-FIT-01</div>
      <div style="font-family:'BR Atkinson',Arial,sans-serif;font-size:40px;font-weight:800;line-height:1.05;white-space:pre;overflow:hidden;width:400px;height:20px">SKU-VERTICAL-01</div>
      <div style="font-family:'BR Atkinson',Arial,sans-serif;font-size:40px;font-weight:800;line-height:1.05;white-space:pre;overflow:hidden;width:90px">SKU-HORIZONTAL-01</div>
      <div style="width:350px;height:80px;overflow:hidden">
        <div id="audit-scrollport" style="height:80px;overflow:auto;font-size:18px;line-height:24px">
          <div style="height:65px"></div>
          <div>Reachable scroll text</div>
          <div style="height:40px"></div>
        </div>
      </div>
      <div style="overflow:hidden;height:12px;font-size:20px;line-height:24px">Permanently clipped text</div>
    `;
    document.body.append(fixture);
  });
  const audit = await page.evaluate(auditPage, { root: "#clip-audit-fixture" });
  const labels = audit.clipped.map(({ label }) => label);
  expect(labels).not.toContain("SKU-FIT-01");
  expect(labels).not.toContain("Reachable scroll text");
  expect(labels).toContain("SKU-VERTICAL-01");
  expect(labels).toContain("SKU-HORIZONTAL-01");
  expect(labels).toContain("Permanently clipped text");
  const scrollable = page.locator("#audit-scrollport");
  await scrollable.evaluate((el) => {
    el.scrollTop = 65;
  });
  const text = scrollable.getByText("Reachable scroll text");
  await expect(text).toBeInViewport({ ratio: 1 });
});

for (const surface of SURFACES) {
  test.describe(surface.title, () => {
    for (const theme of THEMES) {
      for (const { width, height } of WIDTHS) {
        test(`${width} x ${height} ${theme}`, async ({ page }) => {
          await checkState(page, surface, { mode: "portrait", width, height, theme });
        });
      }
      test(`landscape ${LANDSCAPE.width} x ${LANDSCAPE.height} ${theme}`, async ({ page }) => {
        await checkState(page, surface, { mode: "landscape", ...LANDSCAPE, theme });
      });
    }
  });
}

for (const surface of SURFACES) {
  test.describe(`${surface.title} at 200 percent zoom`, () => {
    test.use({ deviceScaleFactor: 2 });
    for (const theme of THEMES) {
      test(`${ZOOM_200.width} x ${ZOOM_200.height} at 2x device scale ${theme}`, async ({ page }) => {
        await checkState(page, surface, { mode: "zoom200", ...ZOOM_200, theme });
      });
    }
  });
}

test.describe("shell bands at the 767/768 and 1279/1280 boundaries", () => {
  const BANDS = [
    { width: 767, nav: "bar", side: null },
    { width: 768, nav: "rail", side: 108 },
    { width: 1279, nav: "rail", side: 108 },
    { width: 1280, nav: "full", side: 216 },
  ];
  for (const band of BANDS) {
    test(`${band.width} px shows the ${band.nav} navigation`, async ({ page }) => {
      await page.setViewportSize({ width: band.width, height: 900 });
      await page.goto("/");
      await expect(page.getByText(SKU).first()).toBeVisible();
      await expect(page.locator(".app")).toHaveAttribute("data-nav", band.nav);
      if (band.side !== null) {
        const box = await page.locator("aside.app-side").boundingBox();
        expect.soft(Math.round(box.width), `${band.width} px sidebar width`).toBe(band.side);
      }
      expect
        .soft(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          `${band.width} px: page-wide horizontal scroll`
        )
        .toBe(true);
    });
  }
});
