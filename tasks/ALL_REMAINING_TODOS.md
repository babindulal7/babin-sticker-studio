# All Remaining TODOs — Babin Sticker Studio

Consolidated summary of completed work and remaining TODOs, manual acceptance gates, and unclosed checklists across `tasks/`, `fable-audit/`, and `docs/` as of `main` (`7d45970`).

## Completed in 2026-12-18 Integration & UX Pass

- **PRs & Branches Reconciled:** Merged PRs `#108`, `#110`, `#111`, `#115`, `#116`, `#117`, `#120`, `#121`, `#122`, `fix/random-id-insecure-origin`, `feat/skin-finish-ui09` unique commits, and `integration/sticker-main-20261218` into `main` (`npm run verify` green: 192 test files, 2,600 tests).
- **Universal Workflow & Single-Job CI:** Installed `docs/DEVELOPMENT-WORKFLOW.md` (identical across Sticker Studio, UIUX Skin, and Rental OS), added `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, and consolidated CI into a single Standard CI job.
- **UX, Wave 1C & TODO Reconciliation (`ce4a0bf`..`7d45970`):**
  - Added collapsible Designer/Print controls & batch drawers (`controlsOpen` / `batchOpen` defaulting open for `< 1440 px` E2E compatibility), empty-category toggle in Library, 44 px touch targets, and steady-card CSS transitions (`docs/RENTAL-HOUSE-IMPROVEMENTS.md`).
  - Added `tests/ui-wave1c-mounts.test.jsx`, `docs/RELEASE-RUNBOOK.md`, updated `docs/roadmap/ST-17.md`, `docs/roadmap/ST-20.md`, `tasks/todo.md`, and ticked merged plan checklists.
  - Pluralized label count in `PrintView.jsx` (`1 label` vs `N labels`).

> **Codebase note:** There are **0** `TODO`/`FIXME` comments in `src/` and **0** open Pull Requests on `babindulal7/babin-sticker-studio`. Most remaining items are manual release gates, hardware/physical tests, or historical plan checkboxes for already-merged PRs.

---

## 1. Release Acceptance & Manual Gates (Fable Audit — Wave 4)

Source: `fable-audit/FABLE_IMPLEMENTATION_ROADMAP.md`, `tasks/todo-fable-audit.md`, `docs/WINDOWS-INSTALL.md`

These items are required before a production desktop release can be signed and distributed:

1. **Code Signing & Notarization Secrets (`DK-03`)**
   - **What:** Configure Windows Authenticode and macOS Developer ID + notarization credentials.
   - **Why:** Prevents OS security warnings and blocks auto-updates from being enabled prematurely (`PACKAGED_RELEASE_UPDATES_APPROVED` intentionally remains `false` until signing is configured).
2. **Release Candidate Packaging (`DK-04`)**
   - **What:** Run `.github/workflows/release-desktop.yml` (manual `workflow_dispatch`) on the exact release commit to produce Windows NSIS + macOS ARM64 DMG/ZIP assets, `SHA256SUMS.txt`, `BUILD-EVIDENCE.txt`, and `latest*.yml` (`--publish=never`).
3. **Windows Install & Persistence Checklist (`ST-07` / `docs/WINDOWS-INSTALL.md`)**
   - **What:** Manually verify on a clean Windows user account:
     - [ ] App opens cleanly with sample Library items.
     - [ ] Adding an item persists after closing and reopening the app.
     - [ ] `Print Now` and the Print page open the native print dialog; test-print one label on A4 or roll.
     - [ ] Uninstalling and reinstalling preserves saved user data.
     - [ ] Confirm `%APPDATA%\Babin Rentals Sticker App\` (or `babin-rentals-sticker-app`) holds `app-storage.json`.
     - [ ] Confirm `Build Mac App` still produces a working macOS app (regression check).
4. **Physical Print, Cut, and Scan Verification**
   - **What:** Test physical output on actual A4, A3, Letter, and Roll printers, vinyl cutter registration marks, and real phone/USB barcode & QR scanners (including small labels `h < 25 mm` with 2-module quiet zones).
5. **Optional Automated Test Follow-ups**
   - **What:** Run the full `npm run test:e2e` Playwright suite end-to-end (`Wave 1C` mount tests are now landed in `tests/ui-wave1c-mounts.test.jsx`).

---

## 2. Skin Transfer & UI Polish Register

Source: `tasks/todo.md`

1. **`UI-03` Shared Kit Audit**
   - **What:** Audit shared buttons, inputs, and dialogs against the UIUX Skin specification for full visual/contract parity.
2. **`UI-09` Full Responsive & Accessibility Matrix**
   - **What:** Run a dedicated browser check across `320, 375, 390, 430, 767, 768, 820, 834, 1024, 1279, 1280, 1440, 1920 px`, short landscape, and `200%` zoom.
3. **`UI-10` Before/After Screenshot Review**
   - **What:** Run `scripts/capture-skin-evidence.mjs` locally against the baseline (`658821a`) and visually review the generated screenshots.
4. **`UI-12` Local Desktop Package Build**
   - **What:** Run `npm run desktop:win` / `npm run desktop:mac` locally (`--publish=never`) and record `SHA-256` hashes and signing status.
5. **Open Findings in `tasks/todo.md`**
   - **`ErrorBoundary` not mounted:** `src/components/common/ErrorBoundary.jsx` exists in the repo, but is not currently wired around pages/routes on `main`.
   - **Mac runner readiness probe:** `verify/self-hosted-runner-readiness-20261213` was noted as queued when last recorded.

---

## 3. Feature Roadmaps (`docs/roadmap/`)

1. **`docs/roadmap/ST-17.md` — Custom Label Dimensions**
   - [ ] Propagate custom sizes into nesting, PDF, SVG/PLT, and preview pipelines.
   - [ ] Add UI for entering custom label dimensions.
2. **`docs/roadmap/ST-20.md` — Production Dashboard & Navigation**
   - [ ] Complete verification of dashboard screen, navigation across all destinations, keyboard shortcuts, focus management, and empty states.
   - [ ] Perform desktop readability and keyboard navigation checks inside the packaged Electron app.

---

## 4. Cross-Repo Workflow & CI Follow-ups (`docs/DEVELOPMENT-WORKFLOW.md`)

1. **Mac Local Repository Synchronization**
   - Run `git fetch origin && git switch main && git pull --ff-only origin main` on the Mac machine (`Babins-Mac-mini` / `BABIN-MAC-FULL-CI`) across all three repositories (`babin-sticker-studio`, `uiux-skin-bros`, `babin-rentals-os`).
2. **In-Flight / Recent CI Runs**
   - **Sticker Studio (`7d45970`):** Confirm Standard CI run `50196715096` completes green.
   - **UIUX Skin (`31a14e4`):** Investigate and resolve Playwright `locator.click` timeout in run `50170487142`.
   - **Rental OS (`3ec2553`):** Passed (`50185031500`).

---

## 5. Historical Plan Checkboxes (Already Merged on `main`)

These markdown files still have unchecked `- [ ]` boxes only because their implementation PRs were merged without ticking the plan docs:

- `docs/superpowers/plans/2026-12-17-designer-quick.md` (13 boxes) — **Implemented & merged via PR #111**.
- `docs/superpowers/plans/2026-12-17-navigation-and-settings.md` (24 boxes) — **Implemented & merged via PR #110**.
