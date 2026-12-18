# UI/UX, navigation and layout audit: Babin Rentals Sticker Studio

- Baseline: `main` at `f621d49`, built app at `http://127.0.0.1:4400/`. Compared with PR #92 (`d60d2e2`) at `http://127.0.0.1:4401/`.
- Method: Playwright (Chromium 1255, headless) scripts in this folder, synthetic data only (3 first-run samples, or 12 to 40 `SYN-*` items seeded through `babin_sticker_items`). Source read in the read-only worktree.
- Platform for every finding unless stated: web build in Chromium on Windows 11. The Electron shell was not run (see section 5).
- All numbers below are measured by the scripts and stored in the named `.json` files. Nothing was fixed.

Scripts and raw data: `lib.cjs`, `01-baseline.cjs` (`01-baseline.json`), `02-matrix.cjs` (`02-matrix-main.json`, `02-matrix-pr92-1440x900_390x844.json`), `03-nav.cjs` (`03-nav-main.json`, `03-nav-pr92.json`), `04-dialogs.cjs` (`04-dialogs-main.json`), `05-designer-library.cjs` (`05-designer-library-main.json`), `06-a11y.cjs` (`06-a11y-main.json`), `07-residual.cjs` (`07-residual-main.json`).

PR #92 versus main: the navigation run produced zero differences (`03-nav-pr92.json` against `03-nav-main.json`), and the layout matrix at 1440x900 and 390x844 is identical except the Designer controls panel, which is 81 px taller (2769 px against 2688 px at 1440x900). Every finding below applies to both builds. One observation against the brief: the "Save current design" button is already present in the main build served at 4400 (`base-1440-light-designer.png`).

---

## 1. Inventory: routes, sections, dialogs, menus, shortcuts

### Pages and sections

| # | Destination | Kind | How it is reached | Shortcut | Notes |
|---|---|---|---|---|---|
| 1 | Library | page (`library`) | sidebar, brand logo button, phone bar | Alt+1 | Default page. Header title "Library", subtitle "N items". |
| 2 | Designer | page (`designer`) | sidebar, phone bar, Library row "Design", bulk "Design N selected", Quick Scan "Design" | Alt+2 | Three internal tabs: Products, Rack & Shelf, Other Stickers. |
| 3 | Print Queue | page (`print`) | sidebar, phone bar, several "Open print queue" buttons | Alt+3 | Right panel holds 13 headed blocks (see UIA-04). |
| 4 | Job history | section of Print Queue (`<details>` at the bottom of the right panel) | sidebar child entry, phone More sheet, Production "Open print queue & job history" | none | Title stays "Print Queue"; no active state (UIA-10). |
| 5 | Verify | section of Print Queue (`<details id="scan-check">`, "Scan check after printing") | sidebar child entry, phone bar tab | none | Exists only when a printable job is queued (UIA-08). |
| 6 | Import | page (`import`) | sidebar, phone More sheet, Library empty state, Quick Scan | Alt+4 | Holds "Legacy app migration" and "Equipment & location label preview" disclosures. |
| 7 | Production | page (`production`) | sidebar, phone More sheet | Alt+5 | Six sub-sections: Overview, Verify / lookup, Dimensions, Costs, Placement, Layout draft. |
| 8 | Load-error screen | replaces the app | only when saved data cannot be parsed | none | "Your saved data could not be opened" + Try again (`lib-main-load-error.png`). |

### Dialogs, sheets and menus observed

| Surface | Opened from | Type | Escape closes | Focus returns to opener | Evidence |
|---|---|---|---|---|---|
| Quick search ("Quick Scan" button) | header, Ctrl+/ | modal, no close button | yes | yes | `dlg-main-1280x800-quick-scan.png` |
| App & Sticker Settings: Brand, Printing, Backup, Updates | header gear, Ctrl+, | modal with 4 tabs | yes | yes | `dlg-main-*-settings-*.png` |
| More sheet (Job history, Import, Production) | phone bar "More" | bottom sheet | yes | yes | `nav-main-390-more-sheet.png` |
| New / Edit equipment item | Library "Add item", row Edit | modal | yes | yes | `dlg-main-*-lib-add-item.png`, `-lib-edit-item.png` |
| Reusable custom sizes | Library "Custom sizes" | modal | yes | yes | `dlg-main-*-lib-custom-sizes.png` |
| Scan QR or SKU | Library "Scan QR" | modal | yes | yes | `dlg-main-*-lib-scan-qr.png` |
| Choose sticker sizes | Library row "Sizes" | modal | yes | yes | `dlg-main-*-lib-sizes.png` |
| Serial numbers | Library row "0/1 serials" | modal | yes | yes | `dlg-main-*-lib-serials.png` |
| Create sticker, Export, More menus | Library toolbar | menu (2 items each) | yes | yes | `dlg-main-*-lib-*-menu.png` |
| Columns | Library table toolbar | disclosure (not a button role) | not probed | not probed | `lib-main-1440x900-columns-menu.png` |
| Row "More actions" | Library row, widths below 1280 only | menu | not probed | not probed | `res-main-library-820x1180-scrolled-right.png` |
| Queue actions | Print Queue | menu | yes | yes | `dlg-main-*-print-queue-actions.png` |
| Print Queue disclosures: Choose individual labels on this page, Edit this stock profile, Used areas, Vinyl cutter, Job history, Scan check after printing | Print Queue right panel | `<details>` | n/a | n/a | `04-dialogs-main.json` (`print-details`) |
| Add to Print Queue? / Clear the print queue? confirmations | Library bulk bar, Queue actions | confirmation | not probed (source only) | not probed | `LibraryView.jsx:1953`, `PrintView.jsx:2202` |

### Keyboard shortcuts

| Keys | Action | Verified | Where defined |
|---|---|---|---|
| Alt+1 .. Alt+5 | Library, Designer, Print Queue, Import, Production; focus moves to `<main>` | yes, all five | `src/utils/navigation.js:5-11`, `BabinRentals-StickerApp.jsx:347-364` |
| Ctrl+/ (Cmd+/) | Open Quick search | yes | `BabinRentals-StickerApp.jsx:333-343` |
| "/" alone | Advertised on the Quick Scan button; does nothing | yes (UIA-06) | `AppShell.jsx:242-250` |
| Ctrl+, (Cmd+,) | Open App Settings | yes | `navigation.js:26-29` |
| Escape | Close the top dialog or menu | yes | `Modal.jsx` |
| Tab / Shift+Tab | Trapped inside dialogs (0 escapes in 40 presses per dialog) | yes | `Modal.jsx:33-97` |
| Arrow, Home, End | Move between Settings tabs | source only | `SettingsModal.jsx:331-334` |
| ArrowLeft / ArrowRight on a column resize handle | Resize a Library column (145 to 165 px after two presses) | yes | `07-residual-main.json` (`resizerKeyboard`) |
| + / −, F, 0, Page Up / Down on the focused print preview | Zoom, fit, reset, page | hint text only, not exercised | hint in Print Queue panel |
| Enter, arrows in Quick search | Add to queue, move through results | hint text only | Quick search dialog |

### Unreachable or reachable only by an obscure path

| Item | Path today | Why it is obscure |
|---|---|---|
| Cutter calibration | Gear, Printing tab, scroll 1739 px of a 2578 px tab | No link from the Print Queue "Vinyl cutter" block; nothing on the Print page mentions calibration (`05-designer-library-main.json`, `friction.c.printPageMentions` is empty). |
| Printer calibration | Gear, Printing tab, scroll 905 px | Same. |
| Scan check (Verify) | Only rendered when the queue has a printable plan | With an empty or blocked queue the nav entry leads to a one-line note (UIA-08). |
| Legacy app migration | Import page, closed disclosure at the bottom | No other entry point. |
| Rack & Shelf and Other Stickers designers | Designer tab, or Library "Create sticker" menu | Not in the navigation; fine on desktop, two taps deep on a phone. |
| Production sub-sections | Production page side list | No shortcut, no deep link; "Verify / lookup" here is a different tool from the sidebar "Verify". |
| Software update panel | Gear, Updates tab | Only surfaced by a banner inside Electron. |
| Sidebar "More" button | Hidden (`display:none`) above 768 px | By design; listed for completeness. |
| Dead code: second collapse-state reader | `AppShell.jsx:20-38` | Never written; see UIA-18. |
| Dead CSS: `.studio-header`, `.studio-global-tools` | `src/config/css/workspace.js:23-34` | Marked LEGACY-SHIM; no element uses it in the shell. |

---

## 2. Checks

| # | Check | Result | Evidence |
|---|---|---|---|
| 1a | Inventory of pages, sections, dialogs, menus, shortcuts | PASS (complete for what is reachable in the web build) | section 1, `01-baseline.json`, `04-dialogs-main.json` |
| 1b | Nothing important is hidden behind an obscure path | FAIL | UIA-15, UIA-08, table above |
| 2a | Desktop sidebar collapse works (issue #79) | PASS: not reproduced. 216 px to 60 px at 1280, 1440 and 1920; persists across reload; expands again; survives a resize to 1100 and back | `03-nav-main.json` (`collapse-*`), `nav-main-1440x900-collapsed-*.png` |
| 2b | Navigation hierarchy and active state | FAIL | UIA-10, `nav-main-section-verify.png` |
| 2c | Labels consistent | FAIL | UIA-11 |
| 2d | Phone bottom bar and More sheet | PASS with remarks: 5 tabs of 76x58 px, sheet 390x290 px, 56 px rows, Escape returns focus to More | `03-nav-main.json` (`phone`), `nav-main-390-more-sheet.png` |
| 2e | Focus moves to the page on page change | PASS: `main#main` focused after every Alt+digit and nav click | `03-nav-main.json` (`shortcuts`) |
| 2f | Last page remembered | PASS for pages (Production restored after reload); sections are not restored (lands on Print Queue top) | `03-nav-main.json` (`rememberedAfterReload`, `afterReloadFromVerify`) |
| 2g | Skip link | PASS: first Tab stop, moves focus to `<main>` | `nav-main-skiplink-focus.png` |
| 3a | No page-level horizontal scroll, 6 viewports x 2 themes x 7 screens | PASS: document, `.app` and `<main>` overflow is 0 in all 84 states | `02-matrix-main.json`, `mx-main-*.png` |
| 3b | No inner horizontal scroll needed for a primary task | FAIL: Library table at 1280, 1440, 1024, 820 | UIA-01, UIA-09 |
| 3c | Primary action visible without scrolling | PASS on every screen and viewport, including 1280x600 (Add item, Add to Print Queue, Print, Choose file are pinned) | `02-matrix-main.json` (`primaries`), `07-residual-main.json` (`short-1280x600`) |
| 3d | Sticky headers | PASS: Library table header stays at the top of its scroller (1 px offset after scrolling 1200 px) | `05-designer-library-main.json` (`headerAfterScroll`), `lib-main-1440x900-scrolled.png` |
| 3e | Dialog height fits the viewport | PASS: all dialogs inside the viewport at 1280x800, 1024x768 and 390x844; bodies scroll | `04-dialogs-main.json` |
| 3f | Dropdown and menu clipping | PASS for the 4 menus probed (all inside the viewport; fixed bottom sheet style on phone) | `04-dialogs-main.json` |
| 3g | Clipped or overlapping text, long text | FAIL | UIA-20, UIA-16, UIA-17 |
| 3h | Light and dark parity | PASS: identical measurements in both themes | `02-matrix-main.json` |
| 4a | Wide-screen workflow: selection on the left, artboard and designer on the right | PARTIAL: honoured as three columns, but the controls column wastes the width | UIA-07 |
| 4b | Scroll needed in the Designer right panel | FAIL (measured, see UIA-07) | `05-designer-library-main.json` (`designer-*`) |
| 5a | Library column sizing | FAIL | UIA-01, UIA-03 |
| 5b | SKU column wastes space | NOT CONFIRMED: column 145 px, widest SKU text plus padding 129 px. The waste is in row height and the Sizes and Actions columns | `05-designer-library-main.json` (`skuCol`) |
| 5c | Row density control exists | PASS that it exists (Compact, Standard, Comfortable); FAIL that it does anything useful | UIA-02 |
| 5d | Adjustable columns exist | PASS: drag or keyboard resize handles, Columns (hide Category, Units), Fit columns, Reset layout | `07-residual-main.json` (`resizerKeyboard`) |
| 5e | Empty, no-match and error states | PASS: "No items yet…" with Add item and Import; "No items match …" with Clear filters; load-error screen | `lib-main-empty-library.png`, `lib-main-1440x900-no-match.png`, `lib-main-load-error.png` |
| 5f | Loading state | NOT RUN: localStorage loads synchronously in the web build, no loading frame could be captured | |
| 6a | Keyboard walk, tab order | PASS for order (follows the visual order, no focus lost off screen); FAIL for cost | UIA-13 |
| 6b | Visible focus | FAIL in one place (Library inline fields) | UIA-12, `res-main-inline-field-focus.png` |
| 6c | Escape, focus trap, focus return | PASS for all 12 dialogs and 4 menus probed | `04-dialogs-main.json` |
| 6d | Accessible names for icon buttons | PASS: 0 unnamed controls on 5 pages at 2 widths (up to 137 controls, 47 icon-only) | `06-a11y-main.json` (`names-*`) |
| 6e | Target size: under 44 px on touch widths, under 24 px on desktop | PASS for buttons, inputs, tabs (0 found); one exception, the 12 px column resize handle | UIA-22 |
| 6f | Contrast of muted text, both themes | PASS: lowest UI text ratio 5.08 (light) and 5.19 (dark); muted `--text-2` is 6.04 to 6.77 light, 7.51 to 8.71 dark; input border 3.48 to 3.73 light, 5.25 to 5.91 dark | `06-a11y-main.json` (`contrast-*`) |
| 6g | Reduced motion | PASS: with `prefers-reduced-motion: reduce` transitions and dialog animations compute to 0.00001 s; 0 inline animations | `06-a11y-main.json` (`reducedMotion`) |
| 6h | Status not by colour alone | PASS for status chips (every chip has icon + word); one semantic problem on size chips | UIA-21 |
| 6i | Landmarks, headings, table semantics | PASS: one `nav`, one `main`, one `h1`, labelled asides, no heading level skips, table caption and `scope` and `aria-sort` | `06-a11y-main.json` |
| 6j | Screen reader pass (NVDA, Narrator) | NOT RUN | |
| 7 | Token and naming consistency | FAIL | UIA-11, UIA-19 |
| 8a | Friction: single label to Print | PASS: 4 clicks, 0 scroll at 1440x900 | `fr-main-a-print-ready.png` |
| 8b | Friction: change paper size | FAIL | UIA-04, UIA-05 |
| 8c | Friction: find cutter calibration | FAIL | UIA-15 |
| 9 | PR #92 differs materially | PASS: no material UI difference found | `03-nav-pr92.json`, `02-matrix-pr92-1440x900_390x844.json` |
| 10 | Electron-specific chrome (title bar, window size memory, updater banner) | BLOCKED: only the web builds were provided | |

Note on the contrast scan: it reported 33 "fails" on the Print Queue page with identical foreground and background colours. All of them are text inside sticker preview artwork (for example "TEST-51X25"), where the scanner cannot resolve the artwork's own background. They are a measurement artefact, not UI text, and are excluded.

---

## 3. Findings

Counts: P0 0, P1 1, P2 9, P3 14, IDEA 1.

### UIA-01: Library row actions are off screen at 1280 and 1440 wide
- Priority: P1. Type: UX. Viewport: 1280x800 and 1440x900 (both themes). Commit: f621d49 (same on d60d2e2).
- Reproduce: open the app at 1440x900 with a fresh profile. Look at the Library table.
- Expected: the row's identity and its main action ("Add to queue") are visible together.
- Actual: the table is 1389 px wide inside a 946 px viewport (786 px at 1280). The header shows SKU, Item, Category, Units and part of Sizes; Status and Actions are hidden. The row buttons sit at x = 1672 to 1814 on a 1440 px screen (`01-baseline.json`). Only at 1920 does it fit (1426 of 1426). No column is frozen, so after scrolling right the SKU and name are gone (`res-main-library-820x1180-scrolled-right.png`).
- Impact: the most direct path from the Library to the queue needs a sideways scroll on the most common laptop sizes, and the user then acts on a row whose name is no longer visible.
- Root cause: fixed initial widths sum to 60 + 145 + 250 + 150 + 84 + 320 + 140 + 240 = 1389 px (`src/utils/libraryLayout.js:4-12`), enforced by `min-width` on `.lib-table` (`src/config/css/library.js:227`). Available width is viewport minus 216 (sidebar) minus 240 (filters) minus 32 (gutters).
- Proposed fix: make the first load fit the container (run the fit logic on mount and on resize when the user has no saved layout), freeze the checkbox + SKU + Item columns on the left and the Actions column on the right, and collapse the Sizes chips into one control (see section 4).
- Regression test: Playwright at 1280x800 and 1440x900, assert `wrap.scrollWidth <= wrap.clientWidth` and that the first row's "Add … to print queue" button is inside the viewport.
- Effort: M. Confidence: high.
- Evidence: `mx-main-1280x800-light-library.png`, `base-1440-light-library.png`, `05-designer-library-main.json`.

### UIA-02: Row density control changes row height by 4 percent; two to three rows fit on a laptop
- Priority: P2. Type: UX. Viewport: all desktop widths. Commit: f621d49.
- Reproduce: Library with 40 items at 1440x900. Switch Row density between Compact, Standard, Comfortable.
- Expected: Compact shows clearly more rows (issue #79 asks for adjustable density).
- Actual: row height is 203 px (Compact), 211 px (Standard), 223 px (Comfortable). Fully visible rows: 3, 3, 2 at 1440x900; 2 at 1280x800; 4 at 1920x1080. 40 items need 8484 px of scroll. On a phone each card is about 483 px (19328 px for 40).
- Impact: scanning a warehouse library of hundreds of items is slow; the control promises something it does not deliver.
- Root cause: density only sets cell height and padding (`src/config/css/library.js:223-225`, 44 / 56 / 72 px), but the row height is set by the Sizes cell: nine 44 px chips wrapping to four lines in a 320 px column (`library.js:210-211`, `.lib-chips` wrap at `library.js:57-58`).
- Proposed fix: in Compact and Standard show one line in the Sizes cell (suggested size chip + "8 sizes" button opening the existing Choose sticker sizes dialog); keep the full chip grid for Comfortable or for an expanded row.
- Regression test: assert row height at Compact is at most 56 px and at least 10 rows are visible at 1440x900.
- Effort: M. Confidence: high.
- Evidence: `lib-main-1440x900-density-compact.png`, `-standard.png`, `-comfortable.png`.

### UIA-03: "Fit columns" does not fit, and makes rows taller
- Priority: P2. Type: bug. Viewport: 1280x800, 1440x900. Commit: f621d49.
- Reproduce: Library, 40 items, Compact density, click "Fit columns".
- Expected: no sideways scroll after fitting.
- Actual: table becomes 1154 px in a 946 px (or 786 px) viewport, so it still scrolls and Actions is still off screen. Rows grow from 203 px to 253 px, SKUs wrap onto two lines ("SYN-" / "LEN-001"), and truncated names rise from 8 of 40 to 32 of 40. At 1920 it works (5 rows visible, 153 px rows).
- Impact: the one button meant to solve UIA-01 makes the table worse on laptops.
- Root cause: `fitLibraryWidths` starts from every column's minimum, and the minimums already sum to 1154 px (`src/utils/libraryLayout.js:4-12` and `:55-70`); there is no step that hides optional columns or collapses Sizes when the minimums do not fit.
- Proposed fix: when minimums exceed the available width, hide Category and Units automatically (they are already optional), then collapse Sizes, before accepting overflow; lower the Actions minimum by using an icon row.
- Regression test: unit test `fitLibraryWidths(946, all)` returns widths whose sum is at most 946 or returns a list of columns to hide.
- Effort: S to M. Confidence: high.
- Evidence: `lib-main-1440x900-fit-compact.png`, `lib-main-1280x800-fit-compact.png`.

### UIA-04: Paper and sheet setup sit below the whole queue list on the Print page
- Priority: P2. Type: UX. Viewport: all. Commit: f621d49.
- Reproduce: Print Queue, click "Add test labels" (13 entries). Try to change the paper.
- Expected: paper, orientation and stock are reachable near the top, before or beside the queue.
- Actual: the right panel is 6311 px tall in a 659 px window at 1440x900 (9.6 screens), 6100 px in 839 px at 1920x1080 (7.3 screens), 6275 px in 333 px on a 390x844 phone (18.8 screens). Block order and offsets at 1440: Job status 25, Print Queue list 749, Print a selection 4710, Sheet setup 4988, Paper & stock 5034, Layout 5502, Vinyl cutter 5905, Outputs 6088, Job history 6196, Scan check 6254. Each queue entry takes about 305 px (354 px with a long name). With an empty queue the paper select is still 724 px below the fold.
- Impact: "change paper size", cutter marks, job history and scan check all move further away as the queue grows; with 50 entries the paper control would be roughly 15,000 px down (extrapolated from 305 px per entry, not measured).
- Root cause: a single-column 380 to 420 px panel (`src/config/css/workspace.js:3`) holding 13 blocks in a fixed order, with the queue list rendered in full above the setup blocks (`src/components/print/PrintView.jsx`, block 9 at `:1915`).
- Proposed fix: see section 4 (Print Queue): a setup strip above the preview, the queue as its own scrolling list with compact rows, and Job history and Scan check as tabs.
- Regression test: with 13 queued entries at 1440x900, assert the Paper select's top is inside the viewport without scrolling.
- Effort: L. Confidence: high.
- Evidence: `res-main-print-with-queue-1440x900.png`, `07-residual-main.json` (`print-with-queue-*`).

### UIA-05: Paper size has two controls that disagree, and the Print page forgets its choice
- Priority: P2. Type: bug. Viewport: all. Commit: f621d49.
- Reproduce: (1) Print Queue, set "Paper Format" to Thermal Roll; the preview header says "Thermal roll". (2) Click Library, then Print Queue again. (3) Separately: with the Print page open, open Settings, Printing, set "Paper Size" to Letter, close.
- Expected: one paper setting, remembered, shown the same way everywhere.
- Actual: after step 1 the stored setting is still A4. After step 2 the Print page is back on A4 (also after a reload). After step 3 the stored setting is Letter but the open Print page still shows A4 until the page is left and reopened. The Designer's "Print Now" uses the Settings value, not what the Print page shows. Labels differ: "Paper Format" with "A4 Sheet (Sheet Packing)", "Thermal Roll (1 Label/Page)" on the Print page; "Paper Size" with "A4", "Roll" in Settings. Orientation, by contrast, is remembered.
- Impact: a user who set Roll on the Print page and comes back prints an A4 layout, or uses Print Now and gets a different paper than the one on screen. That costs sticker stock.
- Root cause: `PrintView` copies the setting into local state once on mount and never writes it back (`src/components/print/PrintView.jsx:241`); Print Now reads `settings.paperSize` (`BabinRentals-StickerApp.jsx:551`).
- Proposed fix: one source of truth (the setting), written from both controls; same label and option text in both; show the active paper next to the Print Now button.
- Regression test: set Roll on the Print page, switch page and back, assert the select still reads Roll and `babin_sticker_settings.paperSize === "Roll"`.
- Effort: S. Confidence: high (runtime and source agree).
- Evidence: `07-residual-main.json` (`paperSize`), `fr-main-b-paper-on-print-page.png`, `fr-main-b-settings-printing-top.png`.

### UIA-06: The Quick Scan button advertises "/" but only Ctrl+/ works
- Priority: P2. Type: bug. Viewport: desktop (the key cap is shown at 1280 and wider). Commit: f621d49.
- Reproduce: click an empty part of the header, press "/". Then press Ctrl+/.
- Expected: "/" opens Quick search, as the key cap, the tooltip ("Scan barcode or press '/' to quickly find and print") and `aria-keyshortcuts="/"` say.
- Actual: "/" does nothing; Ctrl+/ opens the dialog.
- Impact: the fastest path for a scanner-driven warehouse workflow is documented wrongly in three places.
- Root cause: handler requires `ctrlKey || metaKey` (`BabinRentals-StickerApp.jsx:335`); hints are hard-coded as "/" (`src/components/shell/AppShell.jsx:242-250`).
- Proposed fix: either accept a bare "/" when focus is not in a text field (the `isEditableTarget` guard already exists), or change the three hints to "Ctrl+/". The first matches the label and common practice.
- Regression test: e2e: press "/" on the Library page, expect a dialog named "Quick search".
- Effort: S. Confidence: high.
- Evidence: `03-nav-main.json` (`slashOpensDialog: false`, `ctrlSlashOpensDialog: true`, `quickScanHint`).

### UIA-07: Designer right panel needs 3 to 5 screens of scrolling, and wide screens are not used
- Priority: P2. Type: UX. Viewport: 1024 to 1920 wide. Commit: f621d49.
- Reproduce: Library, tick 3 rows, "Design 3 selected". Measure the right panel.
- Expected (owner's intent): selection and library context on the left, artboard and designer on the right, with the common controls in view on a wide screen.
- Actual: the layout is three columns, selection (260 px), live preview, controls (380 px), so the intent is honoured in structure. The controls column is one long scroller:

| Viewport | Columns (selection / preview / controls) | Controls visible | Controls content | Screens | Quantity field offset | Wheel ticks to Quantity |
|---|---|---|---|---|---|---|
| 1024x768 | 174 / 414 / 328 | 552 | 2923 | 5.3 | 2291 | 18 |
| 1280x800 | 243 / 475 / 346 | 584 | 2737 | 4.7 | 2151 | 17 |
| 1440x900 | 260 / 584 / 380 | 676 | 2704 | 4.0 | 2118 | 16 |
| 1920x1080 | 260 / 1064 / 380 | 856 | 2704 | 3.2 | 2118 | 14 |
| 390x844 | stacked | 265 | 2697 | 10.2 | n/a | n/a |

  "Add N to Print Queue" and "Print Now" are pinned below the scroller, so reaching them needs no scrolling (good). But Quantity, which decides the N on that button, is about 2100 px down, after Sticker size, Appearance, QR & display (622 px on its own), Smart layout & layers and Saved styles. At 1920 the preview column is 1064 px wide and the sticker in it is about 480 px wide; the extra 480 px is empty dotted canvas (`des-main-1920x1080-designer-3-selected.png`).
- Impact: the two things changed on nearly every label, size and quantity, are 2100 px apart; a wide monitor gives no benefit.
- Root cause: `grid-template-columns: minmax(0,1fr) clamp(340px,27vw,420px)` caps the controls at 420 px (`src/config/css/workspace.js:3`); the section order is fixed in `DesignerView.jsx`.
- Proposed fix: section 4 (Designer): move Quantity into the pinned footer next to Add, collapse QR & display and Saved styles by default, and at 1600 px and wider lay the controls out in two columns.
- Regression test: at 1440x900 assert the quantity stepper's bottom edge is inside the viewport with the controls scroller at `scrollTop = 0`.
- Effort: M. Confidence: high.
- Evidence: `05-designer-library-main.json` (`designer-*`), `des-main-*-designer-3-selected.png`, `des-main-*-designer-controls-bottom.png`.

### UIA-08: "Verify" does nothing visible when the queue is empty and the panel is scrolled
- Priority: P2. Type: bug. Viewport: all. Commit: f621d49.
- Reproduce: fresh profile. Click "Job history" in the sidebar, then "Verify".
- Expected: a visible explanation, or the entry disabled.
- Actual: the page does not change. A note ("The scan check appears once a print job with labels is queued.") is written into the Job status card at the top of the panel, 1882 px above the visible area (panel `scrollTop` stays at 2052). Focus stays on the sidebar button. Entering Verify first on a fresh page does show the note (`verify-main-1440x900-empty-queue.png`), and with a queued job it works correctly (section opens, scan box focused).
- Impact: a top-level destination that appears dead; on a phone it holds one of five bar slots.
- Root cause: when the section does not exist the effect only sets the note and clears the request; it never scrolls the note into view (`src/components/print/PrintView.jsx:408-417`, note rendered at `:1019-1023`).
- Proposed fix: scroll the note into view and move focus to it, or render an empty-state card in the place where the scan check will appear ("Queue labels to start a scan check" with a "Go to Library" button).
- Regression test: e2e: Job history then Verify on an empty queue; assert `#scan-check-note` intersects the viewport.
- Effort: S. Confidence: high.
- Evidence: `07-residual-main.json` (`verifyAfterJobHistory`), `res-main-verify-after-job-history-empty.png`, `nav-main-section-verify.png`.

### UIA-09: On tablet widths "Add to queue" is 800 px to the right and the row identity scrolls away
- Priority: P2. Type: UX. Viewport: 1024x768 and 820x1180. Commit: f621d49.
- Reproduce: open the Library at 820x1180.
- Expected: a card list (as on phones) or a table that fits.
- Actual: the table is 1239 px wide in a 422 px viewport (626 px at 1024). Category is hidden, Design, Sizes and Edit collapse into a "More" menu, and "Add to queue" starts at x = 1470. After scrolling right only Status and Actions are visible, with no SKU or name (`res-main-library-820x1180-scrolled-right.png`). Two rows fit in 768 px of height.
- Impact: on an iPad-class device in the warehouse the main Library action needs a long sideways swipe and is then anonymous.
- Root cause: the card layout is used only below 768 px; from 768 px the full-width table is used with the same fixed column widths as desktop (`src/config/css/library.js:227`), while the filter rail still takes 240 px.
- Proposed fix: use the card list up to 1023 px, or collapse the filter rail by default and freeze the identity and action columns (as UIA-01).
- Regression test: at 820x1180 assert the first row's SKU text and its "Add to queue" button are both inside the viewport.
- Effort: M. Confidence: high.
- Evidence: `07-residual-main.json` (`library-820x1180`, `library-1024x768`), `mx-main-1024x768-light-library.png`.

### UIA-10: Job history and Verify look like pages but behave like scroll links
- Priority: P2. Type: UX / a11y. Viewport: all. Commit: f621d49.
- Reproduce: click "Job history", then "Verify".
- Expected: the clicked entry shows as current, the header says where you are.
- Actual: the header stays "Print Queue"; `aria-current="page"` stays on Print Queue; the two child entries never get an active state (`03-nav-main.json`, `section-*`). The sidebar has 7 entries, of which 2 are sections of a third. On the phone bar the five slots are Library, Designer, Print Queue, Verify, More; Verify is a section that is usually empty (UIA-08), while Import and Production, real pages, sit in More. On the phone, opening Job history from More leaves More not highlighted and Print Queue highlighted. The section is not restored after a reload.
- Impact: unclear location, and a scarce phone tab is spent on a conditional sub-section.
- Root cause: section entries only call `openPrintSection` and never match `page` (`src/components/shell/AppShell.jsx:180`, `navItems.js:19-35`).
- Proposed fix: either make them tabs inside the Print Queue page (Queue, Job history, Scan check) and drop them from the sidebar, or track the open section so the child entry gets `aria-current="location"` and the header subtitle names it. On the phone bar replace Verify with Import or put Job history and Verify under Print Queue.
- Regression test: after clicking Job history assert exactly one nav entry is marked current and it is the one clicked.
- Effort: M. Confidence: high.
- Evidence: `nav-main-section-job-history.png`, `nav-main-390-job-history.png`, `nav-main-390-verify.png`.

### UIA-11: The same things have different names across screens
- Priority: P3. Type: UX. Viewport: all. Commit: f621d49.
- Observed pairs (all read on screen or in source):
  - "Verify" (sidebar) / "Scan check after printing" (tooltip and section title) / "Verify / lookup" (Production sub-section, a different tool) / "Verify QR decode" (Designer button) / "Verify, dimensions, costs…" (Production subtitle).
  - "Quick Scan" (header button) / "Quick search" (dialog name) / "Scan QR" (Library button, a different dialog titled "Scan QR or SKU").
  - "Paper Format" (Print page) / "Paper Size" (Settings); "Thermal Roll (1 Label/Page)" / "Roll".
  - "App Settings & Branding" (button) / "App & Sticker Settings" (dialog title).
  - "Add to queue" (Library row) / "Add to Print Queue" (bulk bar) / "Add 1 to Print Queue" (Designer) / "Add" (Quick search).
  - "Job history" (nav) / "Job History row density" (control name, `JobHistoryPanel.jsx:81`); "Print Queue" / "print queue" / "queue".
  - Browser title "Babin Rentals Sticker App" / brand word "Sticker Studio".
  - Production page: header "Production", inner heading "Production workspace", side list "Production tools" / aside label "Production sections". No "Dashboard" wording was found.
- Impact: users cannot tell whether two labels mean the same tool; "Verify" in particular names three different things.
- Root cause: strings are defined per component with no shared vocabulary file (`navItems.js`, `AppShell.jsx:241-256`, `ProductionWorkspace.jsx:55`).
- Proposed fix: a short glossary (Scan check, Quick search, Paper, Print queue, Job history) and one constants module for destination names.
- Regression test: a unit test that the dialog title equals the label of the button that opens it for Quick search and Settings.
- Effort: S. Confidence: high.

### UIA-12: Library inline fields remove the focus ring
- Priority: P3. Type: a11y. Viewport: desktop table. Commit: f621d49.
- Reproduce: Tab into a row's Name, Category or Units field.
- Expected: the app-wide 2 px ring (`base.js:16`, which also says "Do not set outline:none").
- Actual: `outline: none`; the only change is a 1 px border going from transparent to `#2456D6` and a light grey fill (`07-residual-main.json`, `inlineFocus`). Nine such fields were flagged in three rows.
- Impact: weak focus indication on the densest keyboard surface in the app (WCAG 2.4.7 is met only marginally; 2.4.13 is not).
- Root cause: `.library-inline-field:focus{…outline:none}` with `!important` overrides (`src/config/css/library.js:194-196`).
- Proposed fix: delete the `outline:none` and keep the border change.
- Regression test: focus the field, assert computed `outline-style` is `solid`.
- Effort: S. Confidence: high.
- Evidence: `res-main-inline-field-focus.png`.

### UIA-13: Keyboard users pass 19 tab stops per Library row
- Priority: P3. Type: a11y. Viewport: desktop. Commit: f621d49.
- Reproduce: Tab from the top of the Library page.
- Expected: a short path to the table and to each row's main action.
- Actual: 12 shell stops, then 24 filter stops; "Add item" is stop 37; each row has 19 stops (checkbox, SKU edit, 3 fields, serials, 9 size chips, 4 actions). 40 items means 760 stops. Designer: the primary action is stop 48.
- Impact: keyboard-only use of the Library is impractical beyond a few rows; the skip link only reaches `<main>`.
- Root cause: every chip and action is its own tab stop (`LibraryView.jsx` row markup); no roving tabindex or grid navigation.
- Proposed fix: make the chip strip one stop with arrow keys (toolbar pattern), and add a second skip link "Skip to equipment table".
- Regression test: count focusable descendants of a row with `tabIndex >= 0`; assert at most 8.
- Effort: M. Confidence: high.
- Evidence: `06-a11y-main.json` (`kbd-Library`, `kbd-library-row`).

### UIA-14: Designer says "Choose equipment in the Library" and "0 selected" while an item is loaded
- Priority: P3. Type: bug. Viewport: all. Commit: f621d49.
- Reproduce: fresh profile, click Designer in the sidebar.
- Expected: either an empty state, or a header naming the loaded item.
- Actual: the header subtitle reads "Choose equipment in the Library" and the left panel "0 selected … Select equipment in Library to build a design batch", while the right panel shows "Sony FX3 Cinema Line Camera Kit, 1 of 3" with a live preview and an enabled "Add 1 to Print Queue".
- Impact: contradictory status; a user may queue a label for the wrong item.
- Root cause: the heading uses `designerItem?.name` (`BabinRentals-StickerApp.jsx:760`) while the view receives `liveDesignerItem`, which falls back to the first batch or library record (`:740-741` and `DesignerView` record stepping).
- Proposed fix: use the same resolved item for the heading, and make the left panel say "Browsing all 3 items" when no batch is selected.
- Regression test: open Designer with nothing chosen; assert the subtitle equals the name shown in the controls panel.
- Effort: S. Confidence: high.
- Evidence: `base-1440-light-designer.png`.

### UIA-15: Cutter calibration is at the bottom of a 2578 px settings tab
- Priority: P3. Type: UX. Viewport: all. Commit: f621d49.
- Reproduce: gear, Printing.
- Actual: 2 clicks, then 1739 px of scrolling in a body that shows 669 px at 1440x900 (579 px at 1280x800, 605 px of 3203 px on a phone). Order: Default code & layout 16, Paper & cutting 229, Toggles 508, Printer calibration 905, Cutter calibration 1739. The tab's own doc comment calls it "three tabs… Calibration sits at the end of Printing" (`SettingsModal.jsx:91`), and there are now four. The Print page's Vinyl cutter block does not link to it.
- Impact: calibration is needed exactly when a cut is off, at the cutter, and it is the hardest setting to find.
- Root cause: both calibration panels are appended to the Printing tab (`src/components/common/SettingsModal.jsx:590-593`).
- Proposed fix: a fifth tab "Calibration" (printer, cutter), and a "Calibrate cutter" link in the Print page's Vinyl cutter block that opens Settings on that tab (the `initialTab` prop already exists).
- Regression test: e2e: from the Print page with cutter marks on, one click reaches a heading "Cutter calibration" inside the viewport.
- Effort: S. Confidence: high.
- Evidence: `fr-main-c-settings-printing-bottom.png`, `05-designer-library-main.json` (`friction.c`).

### UIA-16: On a phone the success toast covers the Add and Print Now buttons
- Priority: P3. Type: UX. Viewport: 390x844. Commit: f621d49.
- Reproduce: Designer on a phone, item with a long name, tap "Add 1 to Print Queue".
- Actual: the toast is 366x145 px at y = 625 and overlaps "Add 1 to Print Queue", "Print Now", Previous and Next. It repeats the full item name (140 characters in the test). The toast body ignores pointer events, so taps pass through to buttons the user cannot see. At 1440x900 it overlaps only the preview.
- Impact: the primary action is hidden for several seconds after each add, which matters when adding labels in a row.
- Root cause: toast anchored at `bottom: tabbar + 16px` (`src/config/css/components.js:202-203`), the same band as the pinned action bar; message built from the whole name (`BabinRentals-StickerApp.jsx:419-423`).
- Proposed fix: on phones show the toast under the header, and truncate the name to about 40 characters.
- Regression test: at 390x844 after an add, assert the toast rectangle does not intersect the action bar.
- Effort: S. Confidence: high.
- Evidence: `res-main-longtext-390x844-toast.png`.

### UIA-17: Phone Designer and Print controls get 265 px and 333 px of an 844 px screen
- Priority: P3. Type: UX. Viewport: 390x844. Commit: f621d49.
- Actual: Designer controls scroller 265 px for 2697 px of content (10.2 screens); Print controls 401 px for 2398 px empty, 333 px for 6275 px with 13 entries. The preview, the "Selected products" bar, the pinned action bar and the tab bar take the rest. The preview's fit message is cut off mid-line under the canvas ("Cut short on this label: …" loses its fourth line, `res-main-longtext-390x844-toast.png`).
- Impact: phone use is possible but slow; fine if phones are a secondary target.
- Root cause: `grid-template-rows: minmax(150px,30%) minmax(0,1fr)` plus fixed bars (`src/config/css/workspace.js:17-21`).
- Proposed fix: let the preview collapse to a 56 px strip when the controls are scrolled; clamp the fit message to two lines with a "more" toggle.
- Regression test: at 390x844 assert the controls scroller is at least 45 percent of the viewport height after scrolling it.
- Effort: M. Confidence: medium (design judgement on how much phone use matters).
- Evidence: `mx-main-390x844-light-designer.png`, `02-matrix-main.json`.

### UIA-18: Two implementations of the sidebar collapse state, one dead
- Priority: P3. Type: bug (latent). Viewport: desktop. Commit: f621d49.
- Observed: collapse works in the web build (see check 2a), so issue #79 is not reproduced here. In source there are two readers with different keys and formats: `src/components/shell/navCollapse.js:4` (`bsa.ui.navCollapsed`, "1"/"0", the one the app uses) and `src/components/shell/AppShell.jsx:20-38` (`babin_sticker_nav_collapsed`, "true"/"false"). The second is read into `desktopCollapsed` (`AppShell.jsx:129`) and used only when `onToggleNavCollapsed` is missing; nothing ever writes that key (it was `null` in every run).
- Impact: none today; a trap for the next change, and a plausible origin of the #79 report on an older build or in Electron (hypothesis, not verified).
- Root cause: leftover from a refactor.
- Proposed fix: delete the copy in `AppShell.jsx`; if #79 still reproduces in the packaged app, test there (not done in this audit).
- Regression test: unit test that only one `NAV_COLLAPSED_KEY` is exported in the shell folder.
- Effort: S. Confidence: high for the duplication, low for any link to #79.
- Remark: in collapsed mode the rail shows icons only (60 px, 45x44 px targets, names kept as accessible names and tooltips), while the tablet rail (108 px) shows icon + label; two different rails for the same idea.

### UIA-19: Tokens exist but one-off values are common
- Priority: P3. Type: UX (consistency). Commit: f621d49. Source reading only.
- Counted in `src/config/css/*.js` and components:
  - Font sizes: 12 distinct values in CSS (13 px 70 times, 14 px 45, 12 px 29, 15 px 15, 16 px 14, then 22, 18, 20, 11, 24, 10, 3 px) plus 42 inline `fontSize` values in JSX (12, 11, 13, 18, 15, 10). There are no type-scale tokens.
  - Radius: tokens used 62 times; raw `8px`, `6px`, `4px`, `5px`, `2px` used 13 times.
  - Gap: 10 distinct values (1, 2, 4, 5, 6, 8, 10, 12, 16, 24 px); no spacing tokens outside the four `SKIN_LAYOUT` values.
  - Inline `style={{…}}` blocks: about 200 across components, of which sticker artwork (`StickerRender.jsx`, 32) is legitimate; examples elsewhere: `UnitEditor.jsx` 18, `SavedManualLabels.jsx` 14, `QrScanModal.jsx` 13, `QrSettingsPanel.jsx` 12, `SoftwareUpdatePanel.jsx` 11.
  - Cross-area class reuse: `lib-density-select` (a Library class) styles the shared `RowDensityControl` and the Import table (`RowDensityControl.jsx:34`, `AdjustableImportTable.jsx:124`); the control is a native `<select>` beside custom `.ui-select` fields, and "Columns" is styled differently from its neighbours "Fit columns" and "Reset layout" (visible in `base-1440-light-library.png`).
  - `!important` overrides and legacy aliases (`--blue`, `--control`, `--muted`) in `library.js:194-196`, `workspace.js:37`.
  - Tab-like controls come in five looks: sidebar items, Library status list (`.lib-tabs`), Designer segmented buttons, Settings tabs, Production side list.
- Impact: small visual drift now, growing cost for every restyle.
- Proposed fix: add `--fs-*` and `--sp-*` tokens, move `lib-density-select` to `ui-select--sm`, and lint for raw px in CSS strings.
- Regression test: a unit test over `APP_CSS` that fails on `font-size:` values outside the token list.
- Effort: M. Confidence: high (counts are from grep).

### UIA-20: Long names are truncated without a way to read them
- Priority: P3. Type: UX. Viewport: desktop. Commit: f621d49.
- Actual: the header subtitle (item name on the Designer page) is cut with an ellipsis and has no `title` (713 px box, 924 px text). Library name fields are single-line inputs: 8 of 40 synthetic names are cut at the default width, 32 of 40 after Fit columns. In contrast the Designer controls heading wraps to 4 lines (83 px) and a queue row with a long name grows to 354 px.
- Root cause: `.app-subtitle{white-space:nowrap}` (`src/config/css/shell.js:75`); name rendered as `<input>` in the row.
- Proposed fix: add `title` to the subtitle; render the name as text that wraps to two lines and becomes an input on click or F2.
- Regression test: with a 140-character name assert the subtitle has a `title` equal to the full name.
- Effort: S. Confidence: high.
- Evidence: `res-main-longtext-1440x900-designer.png`, `res-main-longtext-1440x900-library.png`.

### UIA-21: The suggested size chip uses pressed state and red fill to mean "suggested"
- Priority: P3. Type: a11y. Viewport: all. Commit: f621d49.
- Actual: in each Library row one chip is solid red with a star and `aria-pressed="true"`; its accessible name is "Studio Flagship for CAM-FX3-01" with "suggested" only in the `title`. The other eight have `aria-pressed="false"`. Red is otherwise the brand and error colour.
- Impact: a screen reader hears "pressed", not "suggested"; sighted users may read red as selected or as a warning.
- Root cause: chip markup in `LibraryView.jsx` (row size strip, near `:1072`).
- Proposed fix: put "suggested" in the accessible name, drop `aria-pressed` unless the chip is a real toggle, and use the neutral selected style with the star.
- Regression test: assert the suggested chip's accessible name contains "suggested".
- Effort: S. Confidence: medium (what a click on the chip does was not traced).
- Evidence: `06-a11y-main.json` (`colourOnly`), `a11y-main-size-chips.png`.

### UIA-22: Column resize handles are 12 px wide
- Priority: P3. Type: a11y. Viewport: desktop. Commit: f621d49.
- Actual: `.lib-column-resize` is 12x44 px with `role="separator"`, a name ("Resize SKU column"), `tabindex="0"`, a focus ring and arrow-key support (+10 px per press). Only the pointer width is under the 24 px minimum.
- Proposed fix: widen the hit area to 24 px with a transparent pad.
- Regression test: assert the handle's bounding width is at least 24.
- Effort: S. Confidence: high.

### UIA-23: Quick search has no close button
- Priority: P3. Type: UX. Viewport: all, most visible on phone. Commit: f621d49.
- Actual: every other dialog has a close button; Quick search closes only with Escape or a tap on the backdrop (`04-dialogs-main.json`, `close:false`). On a 390 px phone the sheet is 519 px tall with a 325 px backdrop above it, and there is no Escape key.
- Proposed fix: show the standard close button, at least below 768 px.
- Regression test: assert a button named "Close dialog" exists in the Quick search dialog.
- Effort: S. Confidence: high.
- Evidence: `dlg-main-390x844-quick-scan.png`.

### UIA-24: Sticker thumbnails repeat the logo's alt text
- Priority: P3. Type: a11y. Viewport: all. Commit: f621d49.
- Actual: with 13 queued labels the Print page exposes more than 25 images with `alt="Babin Rentals"` (one per rendered sticker, in the preview and in queue thumbnails).
- Impact: screen-reader noise; the label's own text is already announced by the row.
- Root cause: logo `<img alt>` inside `StickerRender.jsx`.
- Proposed fix: `alt=""` when the sticker is rendered as a preview or thumbnail.
- Regression test: assert at most one non-empty-alt image per queue row.
- Effort: S. Confidence: medium (not checked with a screen reader).
- Evidence: `06-a11y-main.json` (`names-1440x900-Print Queue`, `imgs`).

### UIA-25: "Add from Library" leaves the Designer
- Priority: IDEA. Type: UX. Viewport: desktop. Commit: f621d49.
- Actual: the button in the Designer's left panel navigates to the Library page (focus lands on `<main>` of the Library). The user must tick rows there and use "Add selected to Designer" to come back: at least 3 clicks and two page changes. The right panel has a "Change equipment" disclosure for single items.
- Proposed: an in-place picker (search field + list) in the left panel, which is the "library context on the left" the owner describes.
- Effort: M. Confidence: medium.

---

## 4. Layout recommendations for the top 3 screens

### Library (1280 to 1920 wide)
1. Shell unchanged: 216 px sidebar (60 px collapsed).
2. Filter rail: collapsed to a 48 px icon strip by default below 1440 px, 240 px at 1440 px and wider. Search moves out of the rail into the table toolbar so it stays visible when the rail is collapsed.
3. Toolbar, one row, 56 px: left, search field (320 px) and result count; right, Create sticker, Export, More, and the primary Add item. Second row, 44 px, right aligned: Density segmented control (three icons), Columns, Fit, Reset, all with the same button style.
4. Table, fills the rest, no sideways scroll at 1280:
   - Frozen left: checkbox 44 px, SKU 120 px, Item flexible (minimum 220 px, text wraps to two lines, edit on click).
   - Middle, hideable: Category 120 px (badge only, not text plus badge), Units 64 px, Status 120 px.
   - Size: one cell, 150 px: the suggested size as a single chip plus a "8 sizes" button that opens the existing Choose sticker sizes dialog.
   - Frozen right: Actions 176 px: "Add to queue" button (text) and three 44 px icon buttons (Design, Sizes, Edit).
   - Row heights: Compact 44 px, Standard 56 px, Comfortable 72 px (the values already in `library.js:223-225`). Target at 1440x900: at least 10 rows in Standard.
   - Width check at 1280 with the rail collapsed: available 1280 − 216 − 48 − 32 = 984 px. Fixed columns 44 + 120 + 120 + 64 + 120 + 150 + 176 = 794 px, leaving 190 px for Item, below its 220 px minimum; so Category hides first at this width, leaving 310 px for Item. At 1440 with the rail open (952 px available) the same rule applies; with the rail collapsed (1144 px) all columns fit.
5. Selection: when rows are ticked the bulk bar replaces the first toolbar row (it does already) and stays pinned.
6. 768 to 1023 px: use the phone card list in two columns instead of the table.

### Designer (1440 wide and above; three columns kept)
1. Left, 280 px, "Selected products": search field at the top that searches the whole library (in-place add), then the selected list filling the height, each row 56 px with name, SKU and a remove icon. "Apply size & style to all" and "Queue all selected designs" pinned at the bottom of this column. Helper paragraphs move behind an info icon.
2. Centre, flexible, artboard: header strip 44 px with size name, colour and the Sample text select on the right. The sticker scales to fill up to 70 percent of the column width (at 1920 that is about 740 px instead of 480 px). Zoom controls ("Preview controls", today at offset 2406 in the right panel) become a floating group at the bottom-left of the artboard.
3. Right, 400 px below 1600 px, 720 px (two columns of 348 px) at 1600 px and wider:
   - Pinned top, 120 px: item name (two lines), SKU, Previous / Next, record count.
   - Scrolling body, sections as collapsible cards in this order: Sticker size (open), Appearance (open), QR & display (closed, summary line shows the current choice), Smart layout & layers (closed), Saved styles (closed), Optional smart sizes (closed). In the two-column layout Sticker size and Appearance sit in the left column, the rest in the right column, so the open sections fit in 856 px without scrolling at 1920x1080.
   - Pinned bottom, 128 px: row 1, Quantity stepper (44 + 64 + 44 px) on the left and "N sizes · N stickers" on the right; row 2, "Add N to Print Queue" (primary, 60 percent) and "Print Now" (secondary, 40 percent) with the active paper size written under Print Now.
4. Header subtitle always names the item shown in the right panel.

### Print Queue (1280 wide and above)
1. Setup strip under the page header, one row, 56 px, always visible: Paper (select), Orientation (two-way toggle), Stock (select), Cutter marks (toggle), and a "Sheet options" button that opens Layout (gap, margin, cut guides, used areas) in a popover. This is the single paper control (UIA-05).
2. Below it, two columns:
   - Left, flexible: sheet preview. Page and zoom controls as a floating group at the bottom-centre of the preview, not in the right panel (they take about 330 px there today).
   - Right, 420 px, with three tabs at the top: Queue (count), Job history, Scan check. Selecting the sidebar or phone entries switches the tab, and the tab is the active state (UIA-10).
     - Queue tab: Job status as a compact banner (status chip, one line, "Details" expands the warnings), then the queue list as the only scroller. Each entry 64 px: thumbnail 48 px, name (one line) and SKU · size (one line), quantity stepper, overflow menu. Target: at least 8 entries visible at 1440x900 (today about 2). "Queue actions" and "Print a selection" in the tab's header row.
     - Job history tab: the existing panel at full height.
     - Scan check tab: the scan box, or an empty state with "Go to Library" when nothing is queued (UIA-08).
   - Pinned bottom of the right column: the blocker or warning line (one line, expandable) and the Print button with the paper name on it ("Print 13 stickers · A4, 1 page").
3. Outputs (job bundle, cut files) move into an "Export" menu beside the Print button.
4. Phone: the setup strip scrolls horizontally as chips; preview collapses to a 56 px strip when the list is scrolled; the three tabs stay.

---

## 5. Not covered, and why

- Electron desktop shell (window chrome, remembered window size, native menus, updater banner, real print dialog): only the two web builds were provided and the brief forbids touching `%APPDATA%`. Issue #79 was therefore refuted only for the web build at f621d49.
- Real printing, PDF or cut-file output, camera-based QR scanning, file import beyond the first Import screen: out of the UI and layout scope and need devices or files.
- Screen reader behaviour (NVDA, Narrator), Windows high-contrast mode, browser zoom at 200 percent and 400 percent reflow: not run. Only computed roles, names and styles were checked.
- Loading state: not observable in the web build (synchronous localStorage).
- Save-failure banner and "Not saved" chip: read in source (`BabinRentals-StickerApp.jsx:819-834`), not triggered.
- Inner screens exercised only at their first view: Designer "Rack & Shelf" and "Other Stickers" tabs, the layer editor and PR #92 snap guides (drag interactions), Production sub-sections (Dimensions, Costs, Placement, Layout draft), Import mapping and preview steps, Stock profile editor, Sheet reuse editor.
- The Library "Columns" disclosure and the row "More actions" menu: seen in screenshots, not probed for Escape and focus return (the probe's button-role locator did not match them).
- Hover-only states and tooltips: not captured.
- A single console message "Failed to load resource … 404" appeared on the first page load of some runs and not others; a dedicated request log (`08-404.cjs`) recorded no failing request. Unverified; most likely a favicon request.
- PR #92 was compared at 1440x900 and 390x844 and for navigation only; its other viewports were not re-measured.
- The findings file itself could not be saved by this agent (Write tool refused report files); its content is delivered in this message instead.
