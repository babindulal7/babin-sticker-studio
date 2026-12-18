# Babin Sticker Studio — Audit & Rental-House Improvements

## Implemented in This Pass

1. **Collapsible Designer & Print Queue side panels (auto-collapse below `1440 px`)**
   - Added `data-controls="open" | "collapsed"` layout rules in `src/config/css/workspace.js`.
   - Added **Hide** (`PanelRightClose`) drawer toggles inside both **Designer** (`data-testid="designer-controls-collapse"`) and **Print Queue** (`data-testid="print-controls-collapse"`).
   - Added **Controls** reopen pill buttons (`PanelRightOpen`) in the preview header bar when minimized (`data-testid="designer-controls-reopen"` / `data-testid="print-controls-reopen"`).
   - Both workspaces auto-collapse their right control drawer below `1440 px` to give the live label/sheet preview maximum breathing room on laptops.

2. **Library overflow & zero-count category clutter**
   - Changed `LibraryView` Filters sidebar auto-collapse threshold from `1024 px` to `1440 px`.
   - Added a **Show empty (N) / Hide empty** toggle in the Filters rail so zero-count categories stay tucked away while `All` and the active category remain visible.
   - Tightened `.lib-col-sizes` width in `src/config/css/library.js` (`248px`, `max-width: 260px`) to reduce horizontal scroll overflow on `1280–1440 px` displays.

3. **Designer Select All sizes control**
   - Added **Select all sizes** and **Keep current only** buttons when `Select multiple sticker sizes` is enabled in `DesignerView.jsx`.

4. **Print Queue empty-state declutter**
   - Hid the preview zoom/pager toolbar (`.prt-previewbar`) and `RowDensityControl` when the print queue is empty so staff only see actionable next steps.

## Next Rental-House Reorganization Plan

### 1. Re-frame top-level navigation around rental-house prep

Current routes are locked by existing unit tests (`Library`, `Designer`, `Print Queue`, `Production`). In a dedicated PR (updating `src/components/shell/navItems.js` and `tests/ui-shell.test.jsx`), align labels and workflows to daily rental-house operations:

| Current       | Rental-House Label      | Purpose                                                                                     |
| :------------ | :---------------------- | :------------------------------------------------------------------------------------------ |
| `Library`     | **Gear Catalog**        | Search, filter by kit/category, track serial units (`0/1 serials`), bulk-queue replacements |
| `Designer`    | **Label & Case Studio** | Products, Rack & Shelf, Case/Flight-case labels, Smart Auto Design                          |
| `Print Queue` | **Print Bench**         | Pre-flight checks, sheet/roll reuse, print confirmation, scan-back verification             |
| `Production`  | **Track & Costs**       | Totals, label lifecycle (`Printed → Cut → Verified → Applied`), media costs                 |

### 2. High-impact UX upgrades for rental houses

- **Replace inline Library size button grids** with a single selected-size chip + popover picker so each row shrinks ~60% vertically and eliminates horizontal overflow.
- **Select all / Clear in Designer & Print Queue:**
  - Add batch selection checkboxes and **Select all / Clear** directly in `PrintView` for bulk removal or reprint.
  - Add kit-aware selection in `Designer` (e.g., _Select all in Camera_, _Select all missing labels_).
- **Auto-collapse Designer `Selected products` rail** when `selectedProducts.length === 0`.
- **Kit & Flight-Case presets:** Group serial-numbered gear under parent kits (e.g., _Sony FX3 Kit — Body, Cage, Handle, Batteries_) so one click queues every missing label for the case.
- **Shelf/Rack quick-range mode:** Surface `Rack & Shelf` numbering templates directly from the catalog view.

### 3. Engineering, Performance & Release Hygiene

- **Code-split the initial bundle:** `dist/assets/index-*.js` is currently **1.21 MB** (`467 kB` gzipped). Lazy-load `DesignerView` and `LibraryView` and split vendor chunks in `vite.config.js`.
- **Decompose oversized components:**
  - `PrintView.jsx` (2,395 lines)
  - `DesignerView.jsx` (2,086 lines)
  - `LibraryView.jsx` (2,012 lines)
  - `BabinRentals-StickerApp.jsx` (1,282 lines)
  - `StickerRender.jsx` (1,276 lines)
- **Pin Node version:** Add `.nvmrc` and `"engines": { "node": ">=22.22.1" }` in `package.json` to match `@babel/*` and `lint-staged` requirements.
- **Dependencies:** Upgrade `electron-builder` / `electron-updater` when patches land to resolve the 12 moderate `npm audit` findings (`glob`, `semver`), and plan ESLint 10 migration.
- **CI & Releases:** Reconcile open PRs `#120`, `#121`, `#122`, resolve high-priority issue `#93`, redeploy or retire stale `gh-pages` (Nov 11, 2026), prune stale branches (134 open), and configure GitHub Releases for `#36` / `#76`.
