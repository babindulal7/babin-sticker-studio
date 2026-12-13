# Skin Compact Transfer — Sticker Studio

## Source and scope

Use Skin main's approved compact refinement guidance [sync/FINAL_UIUX_REFINEMENT.md](https://github.com/babindulal7/uiux-skin-bros/blob/main/sync/FINAL_UIUX_REFINEMENT.md). Candidate [Skin PR #35](https://github.com/babindulal7/uiux-skin-bros/pull/35) head 61cb6a68f4285e8c0e505f2a7a9ef16ff8bce7b7 is still a draft; do not treat its browser acceptance as complete or copy its bundled HTML/business logic. Compare against its eventual accepted revision before final visual acceptance. Maintain the existing Sticker React component structure. Initial slice changes desktop fine-pointer shell spacing and the title and nav label type sizes only; preserve navigation width and 44px targets, all touch layouts, default light grey and theme choices.

## Crosswalk / remaining work

| ID    | Sticker area                                    | Transfer target                                                                                                                                           | Status                                                                                                                     |
| ----- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| SX-01 | theme.js, css/base.js, css/components.js        | Shared neutral tokens, typography, compact gaps, status tones; compare existing tokens before altering                                                    | Existing partial parity; audit pending                                                                                     |
| SX-02 | AppShell, css/shell.js                          | Compact header/sidebar, desktop collapse and accessible mobile More                                                                                       | Initial desktop spacing and type-size slice; CI browser check passing; before/after evidence and collapse behavior pending |
| SX-03 | LibraryView, ItemModal, css/library.js          | Compact searchable table, sortable columns, category panel and equipment detail drawer, serial and SKU editing                                            | Reconcile #59 and #60 first                                                                                                |
| SX-04 | DesignerView, css/workspace.js, css/designer.js | Preview-first workspace with compact controls, reusable multi-size/shape picker, custom sizes and text controls; retain latest approved control placement | Reconcile #57–#62; no silent side switch                                                                                   |
| SX-05 | PrintView, css/print.js                         | Compact queue, sticky Print action, grouped paper/printer controls, selection and warnings                                                                | Pending                                                                                                                    |
| SX-06 | ProductionWorkspace, JobHistoryPanel, ScanCheck | Compact operational lists, searchable history, status chips, scan/manual verification                                                                     | Pending                                                                                                                    |
| SX-07 | ImportView, SettingsModal, common components    | Consistent filters, previews, dialogs, keyboard interaction and grouped settings                                                                          | Pending                                                                                                                    |
| SX-08 | All views                                       | Before/after browser evidence and functional regression                                                                                                   | Pending                                                                                                                    |

## Integration ordering

Open feature PRs #57 (manual labels), #58 (saved manual labels, builds on #57), #59 (unit serial/SKU), #60 (categories/sort/panel), #61 (shapes), #62 (custom sizes, based on #61) were observed 2026-12-13. Re-check actual heads and dependencies before touching affected components. Keep feature and visual work isolated; no merges as part of this draft. Use one shared styling layer rather than cloning per-view controls. Do not import Skin's rental-only routes, permissions, prototype data, bundled script or backend. Do not add dependencies solely for visual parity.

## Invariants

Existing storage keys, SKU and serial identity, imports/exports, saved labels, queue selection, multi-size geometry, paper calibration, QR/barcode content, physical print dimensions and output artwork remain unchanged. Duplicate-print history is informational/warning-only; genuine invalid geometry, unsupported stock and other existing safety gates remain enforced. Never hide Print when a valid queue selection exists. Keep light grey default and dark option. Maintain keyboard and screen-reader labels/focus, touch targets >=44px (larger existing targets retained), reduced motion, contrast, no page-wide horizontal overflow.

## Verification

Capture same synthetic fixture before/after on 375, 820, 1024 and 1440 CSS px, both themes, every current view and major overlay; boundary tests 767/768 and 1279/1280, 320px and 200% zoom. Compare desktop workspace area, actual controls, clipping, long names and scroll state. Test import, inline edits, unit serials, multiple sizes and shapes, manual and saved labels, queue changes, print/PDF, warning-only duplicates, calibration, history, scan and backup recovery. Verify print output geometry independently of screen styling. Run repo lint, unit/build and Playwright checks on exact candidate head; record failures and independent review. Do not claim browser acceptance without results. No deployment, installation, live data changes or spending. No merge without authorization.

Initial implementation is not full parity; no measured density or screenshot claim.
