# PR Review: #38 — feat(ui): improve accessibility, shared icons and form feedback

**Reviewed**: 2026-12-11
**Branch**: feat/ui-accessibility-polish → main (head `bdd1666`)
**Decision**: Fix the HIGH finding before merging. The PR is a draft, so nothing was posted to GitHub.

## Findings

### CRITICAL

None.

### HIGH

1. **Add/Edit Item no longer focuses the name field.** `src/components/common/Modal.jsx:61`
   The item form now uses `Modal`, whose focus trap moves focus to the first focusable element, the close button. The `[autofocus]` selector never matches, because React's `autoFocus` focuses the element without setting the attribute. Confirmed in the browser: after **Add Item**, the focused element is "Close modal". Typing goes nowhere and Enter closes the dialog.
   Fix: in `useFocusTrap`, leave focus alone when the container already holds `document.activeElement`. Add a test.

### MEDIUM

2. **Phone touch targets never take effect.** `PrintView.jsx:1110`, `:1374`, `:1408`, `SettingsModal.jsx:485`
   `SheetReuseEditor`, `JobHistoryPanel`, `AwaitingPrints` and `CutterCalibration` gained `isPhone` props that no caller passes. Fix: pass `isPhone`.
3. **Success messages are hidden while an error toast is open.** `BabinRentals-StickerApp.jsx` (`showToast`)
   Errors now stay until dismissed, and every later success message is dropped, not queued. After one error, adding to the queue or saving gives no confirmation. Fix: show the success toast beside the error, or hold it until the error is dismissed.
4. **No tests** for the new behaviour: toast rules, queue-removal undo, bulk actions on filtered selections, dialog focus.

### LOW

5. `Table.jsx`, `Toast.jsx`, `TablePagination` and `Textarea` changes affect code the app does not render.
6. `CutterCalibration.jsx`: the assertive error announcement cannot trigger on a first save attempt, because Save is disabled while there are errors.
7. `LayoutLibrary.jsx`: "Export draft library" uses `Button` with its default `primary` variant, unlike its neighbours.
8. `QuickSearchModal.jsx`: the Design and Add buttons now sit inside the `listbox` beside the options, which is not valid listbox content.
9. `BabinRentals-StickerApp.jsx`: the comment says Ctrl+/ stays off while a dialog is open, but it checks only Settings and Quick Search. The comment above it still describes bare "/".

### Pre-existing (not from this PR)

- `SettingsModal.jsx:485` passes no `showToast` to `CutterCalibration` or `CalibrationPanel`, so their save and error messages never appear.

## Validation Results

| Check                                | Result            |
| ------------------------------------ | ----------------- |
| Type check                           | Pass              |
| Lint and format                      | Pass              |
| Unit tests                           | Pass (723)        |
| Build, bundle size, desktop security | Pass              |
| Browser tests                        | Pass locally (18) |

Local checks ran earlier in this session; the later commit changed only `tests-e2e/smoke.spec.js`.

## Scope

All source changes in the diff (26 files, whitespace ignored) plus the one browser test. Only finding 1 was reproduced in the running app; the others come from reading the code.
