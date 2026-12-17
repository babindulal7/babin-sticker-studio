# Designer Quick Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A short Quick panel, category looks, whole-design undo, and one checked step to queue a batch.

**Architecture:** New logic lives in small pure modules (`categoryDesigns.js`, `batchReview.js`, `designHistory.js`) with their own tests. `DesignerView.jsx` regroups its existing sections into two mounted panels and calls the new modules. The App loads, saves and restores category looks next to product designs.

**Tech Stack:** React 19, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-designer-quick-design.md`

## Global Constraints

- Branch `feat/designer-quick`, stacked on `feat/nav-settings-organize`.
- Existing control labels and test ids stay. No colour literals in `DesignerView.jsx`.
- A product's saved design changes only through autosave, "Save current design" or "Apply size & style to all".
- Touch targets stay at least 44 px; no sideways page scroll from 320 px up.

## Review Focus

1. A saved category look this version cannot read: the Designer opens as if none were set, and the stored value is not overwritten. (Task 1)
2. Undo right after switching product must not bring the other product's design over. (Task 2)
3. A batch with a serialized item set to 2 copies: the screen names it, and the rest can still be added. (Task 3)
4. A large batch (200 products): the screen stays responsive and the add button waits for the full check. (Task 4)
5. A product deleted from the Library while it is in the batch is not queued. (Already covered: the App resolves the batch from the live Library.)

---

### Task 1: Category looks

**Files:** Create `src/utils/categoryDesigns.js`, `tests/categoryDesigns.test.js`. Modify `src/config/tokens.ts` (`STORE_KEYS.categoryDesigns = "babin_category_designs_v1"`), `src/utils/profileBackup.js`, `BabinRentals-StickerApp.jsx`.

**Produces:**

- `designCategory(item): string` ("Cable" when the suggested size is `tc`, else `getEquipmentType`)
- `readCategoryDesigns(raw): { version: 1, looks: Record<string, { sizes, options }> }`, throws on a shape it does not know
- `withCategoryLook(store, category, design | null)`, `categoryDraft(store, item): draft | null`, `mergeCategoryDesigns(local, incoming)`

- [ ] Failing tests: round trip; custom URL and quantity never stored; unknown version throws; cable and lens keys; `categoryDraft` is null with no look; merge takes the backup's look and keeps other local ones.
- [ ] Implement with `sharedDesign` and `storableDesign`.
- [ ] Backup: collected, checked in `profileBackupErrors`, restored by the App (replace takes the backup's, merge joins, a backup without the key changes nothing). Tests in `tests/categoryDesigns.test.js`.
- [ ] App: load with `storeLoadChecked`, save only when the first load was readable, pass `categoryDesigns` and `onSaveCategoryDesigns` to `DesignerView`.

### Task 2: Whole-design undo

**Files:** Create `src/utils/designHistory.js`, `src/hooks/useDesignHistory.js`, `tests/designHistory.test.js`. Modify `DesignerView.jsx`.

**Produces:** `EMPTY_HISTORY`, `recordChange(history, previous, { merge }): history`, `undoStep(history, present): { history, snapshot } | null`, `redoStep(history, present)`; `useDesignHistory({ scope, snapshot, onRestore }): { canUndo, canRedo, undo, redo }`.

- [ ] Failing tests: record, undo, redo, a new change clears redo, 50-step limit, merged changes keep the first starting point.
- [ ] Implement; replace `artworkHistory` in `DesignerView.jsx`. The layer editor's Undo and Redo use the same history.

### Task 3: Batch check rules

**Files:** Create `src/utils/batchReview.js`, `tests/batchReview.test.js`.

**Produces:** `batchRows({ selected, drafts, current, currentKey, categoryDesigns, sameForAll }): { item, key, draft, source: "screen"|"own"|"category"|"shared" }[]`; `checkRows({ queue, rows, items }): (row & { problem: string | null, labels: number })[]`.

- [ ] Failing tests: the priority order in the spec; `sameForAll` ignores own designs and leaves `drafts` unchanged; a refused row has the reason and does not stop the next row; labels counts copies times sizes.
- [ ] Implement `checkRows` with `appendDesignerDrafts`, one row at a time, on the queue as it grows.

### Task 4: Check screen

**Files:** Create `src/components/designer/BatchReviewDialog.jsx`, `tests/batchReviewDialog.test.jsx`. Modify `designer.js` CSS.

**Produces:** `BatchReviewDialog({ isOpen, onClose, rows, sameForAll, onSameForAll, settings, onEdit, onAdd })`.

- [ ] Draw 24 products at a time until all are drawn; the add button reads "Checking 48 of 200" until then.
- [ ] Failing markup tests: source labels, the problem text, "Add 2 of 3 products".

### Task 5: Designer layout

**Files:** Modify `DesignerView.jsx`, `StyleLibraryPanel.jsx` (an `onLibrary` callback), `designer.js` CSS, tests and browser tests that use moved controls. Create `src/components/designer/PreviewToolbar.jsx`, `tests-e2e/designerQuick.spec.js`.

- [ ] Regroup into Quick and Advanced as the spec lists them; toolbar above the preview; new action bar for a batch.
- [ ] Browser tests: a batch of three queued in one press without saved designs; same look for all leaves saved designs alone; a category look is used for the next lens; undo and redo of colour, also with Ctrl+Z; Ctrl+Z in a text field does not undo the design.

### Task 6: Full check and pull request

- [ ] `npm run verify`, all browser tests, screenshots at 1440, 820, 390 and 320 px, independent review, draft pull request on top of the menu pull request.
