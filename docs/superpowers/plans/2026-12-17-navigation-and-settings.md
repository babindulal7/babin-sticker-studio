# Navigation and Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Four menu entries, tabs on the Print Queue page, one Verify place, and Settings tabs that each hold one subject.

**Architecture:** Task 1 ports commit `ed1ca1b` (branch `feat/nav-four-destinations`) onto the final candidate. Task 2 moves the label lookup out of `ProductionWorkspace.jsx` into its own component, mounted in the Verify tab. Task 3 regroups `SettingsModal.jsx` without changing any stored key.

**Tech Stack:** React 19, Vite, Vitest (static markup tests), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-navigation-and-settings-design.md`

## Global Constraints

- No change to stored settings keys, items, queue, history or backup format.
- Page id `production` and `PRINT_SECTIONS` ids stay as they are. The menu label stays "Production".
- The Print button stays visible under every Print Queue tab.
- Touch targets stay at least 44 px; no sideways page scroll from 320 px up.
- `npm run verify` passes, including the 1500 kB bundle limit.

## Review Focus

1. A browser session that remembered Production's old "Verify / lookup" tool opens Overview, not a blank page. (Task 2)
2. A saved start page of `import` still opens Import, with Library marked current in the menu. (Task 1)
3. A reset while a cutter field holds an invalid number clears the field back to the default, even when the saved value already was the default. (Task 3)
4. A scan check in progress keeps its reads after a visit to Job history. (Task 1, covered by the ported test)
5. Verify with an empty queue still finds an earlier printed label. (Task 2)

---

### Task 1: Four menu entries and Print Queue tabs

**Files:**

- Modify: `BabinRentals-StickerApp.jsx`, `src/components/shell/AppShell.jsx`, `src/components/shell/navItems.js`, `src/utils/navigation.js`, `src/components/print/PrintView.jsx`, `src/components/library/LibraryView.jsx`, `src/components/verify/ScanCheck.jsx`, `src/config/css/shell.js`, `src/config/css/print.js`
- Delete: `src/components/shell/MoreSheet.jsx`
- Test: `tests/navigation.test.js`, `tests/ui-shell.test.jsx`, `tests/ui-print.test.jsx`, `tests-e2e/*.spec.js` touched by `ed1ca1b`

**Interfaces:**

- Produces: `PRINT_TABS` and `printTabForSection(sectionId): "queue"|"history"|"verify"` in `src/utils/navigation.js`; `NAV_ITEMS` with ids `library, designer, print, production`; `menuPage(page: string): string` in `navItems.js`, which returns `"library"` for `"import"` and the page itself otherwise.

- [ ] **Step 1:** `git cherry-pick --no-commit ed1ca1b`. Resolve: keep the `/` shortcut, `shortLabel: "Print"`, the Create sticker menu and queue density from the candidate; take the four entries, tabs and Import button from `ed1ca1b`.
- [ ] **Step 2:** Change the expected label in the ported tests from "Dashboard" to "Production".
- [ ] **Step 3:** Add failing tests in `tests/ui-shell.test.jsx`: `menuPage("import") === "library"`, and the shell rendered with `page="import"` has exactly one `aria-current="page"`, on Library.
- [ ] **Step 4:** Implement `menuPage` and use it for `aria-current` in `AppShell.jsx`.
- [ ] **Step 5:** Add a failing browser test in `tests-e2e/dashboard.spec.js`: Production's "Open print queue & job history" lands on the Print Queue page with the Job history tab selected. Pass `onOpenPrint={() => openPrintSection(PRINT_SECTIONS.JOB_HISTORY)}` in `BabinRentals-StickerApp.jsx`.
- [ ] **Step 6:** Run `npx vitest run`. Expected: all pass. Commit.

### Task 2: One Verify place

**Files:**

- Create: `src/components/verify/LabelLookup.jsx`
- Modify: `src/components/production/ProductionWorkspace.jsx`, `src/components/print/PrintView.jsx`, `src/components/shell/navItems.js` (Production subtitle)
- Test: `tests/labelLookup.test.jsx`, `tests/ui-production.test.jsx`, `tests-e2e/ui-production.spec.js`, `tests-e2e/navigation.spec.js`

**Interfaces:**

- Consumes: `history` from `useJobHistory()` as `PrintView` already holds it, `items`.
- Produces: `LabelLookup({ items = [], history })`, which renders the find form, the results with scan observations, and the batch scan disclosure (`data-testid="batch-scan-verify"`).

- [ ] **Step 1:** Write failing tests: `LabelLookup` with a ready, empty history shows "Find label" disabled and "Batch scan-to-verify"; with `status: "error"` it shows `history.error` and no form; Production markup has five tools and no "Verify / lookup".
- [ ] **Step 2:** Move `ScanObservation`, `LABEL_TONE`, `NOT_FOUND_TEXT` and the `tab === "verify"` markup into `LabelLookup.jsx`, with the row density control (storage key `production`, so the saved choice is kept). Drop the "Open print queue & job history" button there: Job history is the next tab.
- [ ] **Step 3:** Mount it in the Verify tab under the scan check, in a card titled "Find a printed label". Remove the tool, its state and the now unused density control from Production.
- [ ] **Step 4:** Browser tests: with an empty queue, the Verify tab shows the scan check reason and finds "Not found" for an unknown tag; with `bsa.ui.production` set to `verify` in sessionStorage, Production opens on Overview.
- [ ] **Step 5:** Run `npx vitest run`. Expected: all pass. Commit.

### Task 3: Settings tabs

**Files:**

- Modify: `src/components/common/SettingsModal.jsx`, `src/components/common/SoftwareUpdatePanel.jsx`
- Create: `src/utils/settingsDefaults.js`
- Test: `tests/settingsDefaults.test.js`, `tests/ui-designer.test.jsx`, `tests-e2e/ui-designer.spec.js`, `tests-e2e/ui-shell.spec.js`, `tests-e2e/smoke.spec.js`

**Interfaces:**

- Produces: `STICKER_DEFAULT_KEYS = ["defaultTheme","defaultCodeType","logoPlacement","fontScale","showPhone","showCategoryBadge","showIfFound","codeOnSmallLabels"]`, `PRINT_DEFAULT_KEYS = ["paperSize","cutterBleedMm","cutterGapMm","showCutMarks"]`, `resetSettings(settings: object, keys: string[]): object`.

- [ ] **Step 1:** Write failing unit tests: `resetSettings` changes only the listed keys; the two key lists do not overlap; neither contains `brand`, `phone`, `website`, `propertyText`, `customLogo` or any `qr*` key.
- [ ] **Step 2:** Implement `src/utils/settingsDefaults.js`.
- [ ] **Step 3:** Write failing markup tests: tab labels are "Brand & stickers", "Printing", "Backup", "Updates"; the Printing panel has no "Logo Placement", "Default Code Type" or "Show phone number on stickers"; the Backup panel has no "Software update".
- [ ] **Step 4:** Regroup the fields as the spec lists them. Tab ids stay `brand`, `printing`, `backup`, `updates`, so `openSettingsTab` is unchanged. Field labels stay as they are.
- [ ] **Step 5:** Add the two reset buttons, each opening a `ConfirmDialog` that lists what it changes. Remount the number fields after a reset (a counter in their `key`).
- [ ] **Step 6:** Move the backup advice to `SoftwareUpdatePanel.jsx`: "Export a backup before installing a desktop release. Do not install test-only packages or unverified downloads."
- [ ] **Step 7:** Browser tests: cancel leaves bleed at 1.5; confirm returns it to 1 and keeps code type "Barcode"; an invalid bleed entry is cleared by the reset.
- [ ] **Step 8:** Run `npx vitest run`. Expected: all pass. Commit.

### Task 4: Full check and pull request

- [ ] **Step 1:** Update `docs/roadmap/ST-20.md` (shortcuts, tabs) and the roadmap's "Main views" line with a dated note that Print History is a Print Queue tab.
- [ ] **Step 2:** `npm run verify`, then `npx playwright test --trace off` on a free port. Expected: all pass.
- [ ] **Step 3:** Screenshots at 1440 and 390 px of the menu, each Print Queue tab and each Settings tab. Look at each one.
- [ ] **Step 4:** Independent review of the whole branch. Fix what it finds.
- [ ] **Step 5:** Push and open a draft pull request against `integration/sticker-final-candidate-20261218`.
