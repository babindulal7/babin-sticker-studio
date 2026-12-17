# Fable UI/UX & Design Studio Recommendations

Derived strictly from Domain A ([findings-ui.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/ui/findings-ui.md)) and Domain C ([findings-studio.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/studio/findings-studio.md)), grounded in captured screenshots under `fable-audit/evidence/ui/` and [FABLE_DESIGN_STUDIO_PROOFS/](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_DESIGN_STUDIO_PROOFS/README.md).

---

## 1. High-Impact Structural Fixes (P1)

1. **Make the Library table fit `1280–1440 px` without horizontal scrolling (`UI-01`, `UI-11`)**
   - *Evidence:* `main-1440-library-light.png` (`scrollW 1389 > 946`), `main-768x1024-library-light.png` (`1239 > 370`).
   - *Recommendation:* Collapse the `244 px` Filters dock by default below `1280 px` (or convert rows to compact cards on `768–1024 px`), tighten secondary column widths/merge duplicate Category text+badge (`UI-17`), keep `Status` and `Actions` pinned visible, and shorten search placeholder to `"Search SKU or name"`.
2. **Fix tablet & edge-breakpoint layouts (`UI-02`, `UI-03`)**
   - *Evidence:* `main-768x1024-designer-light.png`, `main-700x800-production-light.png`.
   - *Recommendation:* In `designer.js:105`, widen the left column floor or allow button wrapping (`white-space: normal`) so `Add from Library` and `Save current design` never bleed past borders at `768 px`. In `production.js:130`, remove the legacy `@media(max-width:1000px) and (min-width:641px)` override so `src/config/breakpoints.js` (`768`/`1280`) is the sole contract.
3. **Align advertised keyboard shortcuts & destructive-action copy (`UI-04`, `UI-05`)**
   - *Recommendation:* Either support bare `/` when focus is outside editable inputs or update `AppShell.jsx:242-250` badge/`aria-keyshortcuts`/tooltip to `Ctrl+/` (`⌘/`). Update `SettingsModal.jsx:710-713` immediately so Backup copy states Replace is **blocked** if the safety snapshot cannot be saved.
4. **Restore truthful Designer controls & category badges (`DS-01`–`DS-04`)**
   - *Evidence:* `proof-grid-badges-bugs-custom.png`, `proof-live-designer-main.png`.
   - *Recommendation:*
     - Unify `qr_url` across `onUpdateProductUrl`, `savedProductQrPayload`, and `labelShopLink` (`DS-01`/`QP-01`), and update placeholder from `/equipment/` to `/products/`.
     - Fix `getEquipmentType` order so `"Monitor"` is not swallowed by `"Wireless"`, use `\bwire\b` in `suggestTemplate`, and wire or remove the 7 unreachable icon keys (`DS-03`, Issue `#93`).
     - Render `TypeBadge` consistently on `t2x`/`t2l`/`t2m`/`t3` in QR `auto` mode — or explicitly explain why compact QR mode suppresses it (`DS-02`, Issue `#93`).
     - Honor `logoPlacement="hidden"`, `showName`, `showSku`, `showBrand`, `showWebsite`, and `qrPlacement="left"` in `SIDE_LOGO` and `compactLogo` paths; either implement `"header"` layout or remove it from the `<Select>` (`DS-04`).
5. **Fix default `t4` clipping & upgrade `markShortenedText()` (`DS-05`)**
   - *Recommendation:* Refit `t4` footer (`"PROPERTY OF BABIN RENTALS"` clips `8.47 mm` on all 3 themes!) and extend `markShortenedText` to detect ancestor-frame clipping and sibling QR/logo collisions (catches `custom-rounded-550-300-20` `+0.74 mm` and `custom-rect-450-1000-0` `+11.57 mm`).

---

## 2. Navigation, Mobile & Copy Clarity (P2)

- **Center phone `More` icon (`UI-06`):** Add `align-items: center` to `.app[data-nav="bar"] .app-nav-more` (`shell.js:62-63`).
- **Fix `320 px` bottom-bar truncation (`UI-07`):** Use short bar label `"Print"` at `<= 360 px` so `Print Queue` never reads `Print Qu...`.
- **Add scroll hint on phone Production tool strip (`UI-09`):** Apply the existing `[data-fade-end="true"]` mask from `components.js:86` (or wrap pills) so `Costs`, `Placement`, and `Layout draft` are discoverable.
- **Unify Designer active-item context (`UI-10`, `DS-18`):** Show the actively previewed item name in the header subtitle and distinguish `"Batch queue: 0"` from `"Editing: Sony FX3..."`.
- **Fix `Reset printing defaults` scope on PR `#92` (`UI-13`):** Move the button out of `Default code & layout` into the tab header/footer, label its exact scope (`Code, layout, paper & cutting`), and add confirmation before overwriting measured cutter values.
- **Add `<link rel="icon">` (`UI-12`):** Eliminate `/favicon.ico` HTTP `404` console noise on fresh load.
- **Resolve Production Overview print button (`UI-08`, owner decision):** Decide whether `"Open print queue & job history"` should invoke `openPrintSection(PRINT_SECTIONS.JOB_HISTORY)` (as in `16e8ad5`) or narrow the button label to `"Open print queue"`.

---

## 3. Design Studio Artwork & Preset Decisions (P1/P2/P3)

- **Align `TEMPLATES` with Babin's stock (`DS-06` — owner decision):** `51×19 mm` (79 rows) and `20×5 mm` (69 rows) account for 65.8% of classified `Sticker size.md` rows yet have no preset, and 0/7 ER-L41 sizes exist. Promote `t2` (`38×19 mm`) out of `"More sizes"` if actively used, and add owner-approved presets with documented code-on-small policies.
- **Logo vs category word priority (`DS-08` — owner decision):** On 40–45 mm labels, `a6755f9` shrinks logos to `3.74 mm` outer (`2.14×1.40 mm` graphic) while still cutting 18 words. Prefer keeping a legible logo floor (e.g., ≥6 mm) and using short icon-only badges or category abbreviations on narrow labels rather than sub-4 mm logos.
- **Consolidate geometry engines (`DS-11`):** Merge overlapping rules between `customDimensions.js`, `customTemplate.js`, `layoutDraft.js`, and `smartStickerLayout.js` into a single canonical contract feeding preview, preflight, and print planner.
- **Fix `LayoutArtwork` warning box (`DS-12`):** Apply `mixBlendMode: "multiply"` on `warning`, support `customLogo` and `qrConfig`, and add `overflow: hidden` so `markShortenedText` inspects editable layers.
- **Fix barcode heights & marketing/warehouse limits (`DS-10`, `DS-13`, `DS-14`):** Enforce a ≥5 mm barcode height warning (`t2m` `3.18 mm`, `t3` `3.81 mm`); either encode verified HTTPS links on marketing labels or remove `"Set verified QR link"`; align `warehouseNumbering` badge/title limits (`16`/`60`) with `manualLabelProblems`.
- **Quick P3 polish wins (`UI-14`–`UI-19`, `DS-16`–`DS-18`):** Fix `Win32 (unknown)` capitalization, Settings JSDoc (`4` tabs) + consider consolidating duplicate update card, scope `Row density` to `Verify / lookup`, replace curved `inset` box-shadow with straight `::before` bar, use neutral ink for active Library size chip instead of solid `--red`, shorten empty button copy to `"Print 0 Stickers"`, fix round/oval mini-icons & non-breaking `mm` wraps, rename `t2l` (`"Medium Square"` → `"Medium Wide"` or similar), and reset `customLogoFailed` when `customLogo` URL changes.

---

## 4. Confirmed Strengths to Preserve

- **WCAG 2.1 AA contrast** passes `127 / 127` checks (`5.08:1`–`17.60:1`) in both light and dark themes.
- **44×44 px minimum touch targets** pass on every audited desktop, phone (`390×844`), and modal screen.
- **Keyboard accessibility** (`Skip` link, `2 px` `:focus-visible`, `Alt+1..5`, `Ctrl+,`, `Ctrl+/`, APG tablist arrows, `Escape` focus restore from click triggers) works cleanly.
- **Phone Settings 2×2 tab grid** displays all 4 tabs cleanly with zero horizontal scroll at `320 px` and `390 px`.
