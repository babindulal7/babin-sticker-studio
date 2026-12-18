# ST-01: V2 requirement status, checked against the code

- **Date:** 2026-12-18
- **Base:** `origin/main` at `9e84a8c` (Merge pull request #124)
- **Source of requirements:** the owner's Three Repository Master Completion Plan, Sticker Studio section (ST-02 to ST-13). The repository has no separate V2 master specification. The closest documents are `docs/V2-PROGRESS.md` (ST-21 to ST-50) and `docs/MI-REGISTER.md` (the 100-item audit, which is ST-12).
- **Method:** each requirement was looked up in the code by name and behaviour. Evidence gives the file and function or line. This is a reading of the code, not a run of the app.

## How to read the status

- **Done:** the code does it, and a unit or browser test covers it.
- **Partial:** some of it is there, and the gap is named.
- **Missing:** nothing in the code does it.
- **Blocked:** it can't be checked or done here. It needs the running desktop app, real hardware, the owner's data or an owner decision.

The previous "Done (Local)" entries in `V2-PROGRESS.md` are kept only where the code and tests back them.

## Summary

| Area                               | Done | Partial | Missing | Blocked |
| ---------------------------------- | ---- | ------- | ------- | ------- |
| ST-02 Navigation and states audit  | 3    | 3       | 0       | 1       |
| ST-03 Shared UI tokens from Skin   | 1    | 1       | 0       | 0       |
| ST-04 Free Designer editing        | 17   | 3       | 0       | 0       |
| ST-05 Projects, autosave, recovery | 5    | 0       | 0       | 1       |
| ST-06 Equipment Designer           | 5    | 1       | 0       | 0       |
| ST-07 Sizes, shapes, presets       | 5    | 1       | 0       | 0       |
| ST-08 Library                      | 8    | 0       | 0       | 1       |
| ST-09 QR                           | 4    | 0       | 0       | 1       |
| ST-10 Print pipeline               | 8    | 1       | 0       | 1       |
| ST-11 Performance and stability    | 7    | 0       | 0       | 0       |
| ST-12 100-point UX audit           | 1    | 0       | 0       | 0       |
| ST-13 Packages and hardware        | 0    | 0       | 0       | 3       |

Nothing in the plan is entirely missing from the code. The real gaps are the Partial rows below and the Blocked rows, which need hardware or the owner.

## ST-02: Navigation, states and responsive layout

| Requirement                     | Status  | Evidence                                                                                                                                                 |
| ------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navigation and page switching   | Done    | `src/components/shell/navItems.js`, `AppShell.jsx`; Alt+1 to 4 in `BabinRentals-StickerApp.jsx`; e2e `navigation.spec.js`, `navigationFollowups.spec.js` |
| Sidebar collapse                | Done    | `src/components/shell/navCollapse.js`; e2e `ui-shell.spec.js` "collapses to rail and restores"                                                           |
| Responsive layouts              | Done    | e2e `ui-responsive.spec.js`, `ui-library.spec.js` (820 to 1440 px), `ui-print.spec.js` and `ui-designer.spec.js` (375 px)                                |
| Keyboard focus                  | Partial | Dialog focus traps and `isDialogOpen` guards exist; no single audit of focus order across all pages                                                      |
| Loading, empty and error states | Partial | Empty queue and empty Library states are tested (`ui-print.spec.js`); no page-by-page list of loading and error states                                   |
| Selection persistence           | Partial | Designer section is remembered (MI-004, `onSectionChange`); Library selection across page switches not checked                                           |
| Page transitions                | Blocked | Panel slide-ins exist (`panelFadeIn` in `css/workspace.js`); judging how they feel needs the running app                                                 |

## ST-03: Shared UI tokens from Skin

| Requirement                                               | Status  | Evidence                                                                                                                                       |
| --------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared tokens and `.ui-*` components                      | Done    | `src/config/theme.js` (`LAYOUT_TOKENS`), `src/config/css/components.js`, `src/config/skinReference.js`; `tests/cssTokenUsage.test.js`          |
| Adapted to desktop design work, not copied rental screens | Partial | `SKIN_COMPACT_CSS` is desktop-only; a written design contract with the Skin repo is not in this repo (plan step 2 depends on Skin #46 and #49) |

## ST-04: Free Designer editing

| Requirement                                 | Status  | Evidence                                                                                                       |
| ------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| Independent projects and canvas             | Done    | `freeDesignDoc.js`, `FreeDesignCanvas.jsx`; 40 x 40 mm default                                                 |
| Editable text, images, logos, shapes, lines | Done    | layer types in `freeDesignDoc.js`; image layer and SVG sanitising in the asset code                            |
| QR layer                                    | Done    | `freeDesignDoc.js`, `freeDesignCodes.js` (`qrModulesFor`), preflight `EMPTY_QR` and `QR_TOO_LONG`              |
| Barcode layer                               | Done    | real Code 128 bars since the barcode fix (`freeDesignSvg.js`, `data-code128`); `tests/freeDesignCodes.test.js` |
| Selection and multi-select                  | Done    | `selectedIds` in `FreeDesignerWorkspace.jsx` and `FreeDesignCanvas.jsx`                                        |
| Drag, resize, rotation                      | Done    | `FreeDesignCanvas.jsx`, `freeDesignOps.js`                                                                     |
| Snapping                                    | Done    | `FreeDesignCanvas.jsx` snapping                                                                                |
| Guides and rulers                           | Done    | rulers and guides in `FreeDesignCanvas.jsx`                                                                    |
| Zoom and pan                                | Done    | `FreeDesignerWorkspace.jsx` zoom controls                                                                      |
| Alignment and distribute                    | Done    | `freeDesignOps.js` align functions                                                                             |
| Grouping                                    | Done    | `freeDesignOps.js` group and ungroup                                                                           |
| Layer order                                 | Done    | bring forward and send backward in `FreeDesignerWorkspace.jsx`, context menu (ST-43)                           |
| Lock and hide                               | Done    | `locked` and `hidden` layer fields                                                                             |
| Duplicate                                   | Done    | `freeDesignOps.js`                                                                                             |
| Undo and redo                               | Done    | `pushHistory` in `freeDesignOps.js`, bounded by `maxSteps = 60`                                                |
| Keyboard shortcuts                          | Done    | ignored while typing in another script or a dialog is open (MI fix c36d12c)                                    |
| Copy and paste                              | Done    | clipboard in `freeDesignOps.js`                                                                                |
| Smart guides between objects                | Partial | snapping exists; whether it snaps to other objects' edges and centres needs the running app                    |
| Touch and pen input                         | Partial | pointer events are used; not tested on a touch screen                                                          |
| Large designs (many layers)                 | Partial | path complexity bounds exist; no test with hundreds of layers                                                  |

## ST-05: Save, reopen, autosave and recovery

| Requirement                                                    | Status  | Evidence                                                                                                                                                                                                |
| -------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save and reopen projects                                       | Done    | `freeDesignStore.js`, My Designs tab                                                                                                                                                                    |
| Autosave                                                       | Done    | `saveDesignNow` in `FreeDesignerWorkspace.jsx`; newest save wins (a3823dc)                                                                                                                              |
| Crash recovery                                                 | Done    | recovery banner, recovery slot saved with the project                                                                                                                                                   |
| Corrupt or unreadable store fails safely                       | Done    | `loadFreeDesignState` returns `ok: false` and autosave pauses; `tests/freeDesignStoreLoad.test.js`                                                                                                      |
| Versioned templates and old formats                            | Done    | Free Design documents have one schema version (`DESIGN_SCHEMA_VERSION = 1`); a newer version opens read-only so nothing is lost (`validateDesignDocument`, tested in `tests/v2-free-designer.test.jsx`) |
| No backup or settings migration needed for a routine reinstall | Blocked | needs an installed app on Mac and Windows (ST-13)                                                                                                                                                       |

## ST-06: Equipment Designer

| Requirement                                               | Status  | Evidence                                                                                                                                                  |
| --------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Selected Library items on the left, designer on the right | Done    | `.dsg-workspace` grid areas `selection preview controls` (`css/designer.js`); e2e `ui-designer.spec.js` "selected products are left of the design editor" |
| Editable name, SKU and serial per unit                    | Done    | `UnitEditor.jsx`, `ItemModal.jsx`                                                                                                                         |
| Copy count                                                | Done    | quantity stepper and Copies setting (`LibraryView.jsx`, `QuantityStepper.jsx`)                                                                            |
| Category icons kept on automatic designs                  | Done    | `CategoryLook.jsx`, category icon handling in `StickerRender.jsx`                                                                                         |
| Logo placement                                            | Done    | `logoPosition` in `StickerRender.jsx` and `DesignerView.jsx`                                                                                              |
| Babin Rentals text when the logo can't fit                | Partial | text fallback exists in `StickerRender.jsx` and `LayoutArtwork.jsx`; the rule for when the logo "fits" is not covered by a test at every size             |

## ST-07: Sizes, shapes and presets

| Requirement                             | Status  | Evidence                                                                                                                                                           |
| --------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Custom sizes and shapes                 | Done    | `customTemplate.js` (rect, rounded, circle, oval), `CustomSizeEditor.jsx`                                                                                          |
| Saved presets                           | Done    | layout and style libraries (`LayoutLibrary.jsx`, `StyleLibraryPanel.jsx`)                                                                                          |
| Mixed-size printing                     | Done    | `PrintView.jsx` mixed size packing; e2e `all-label-sizes.spec.js`                                                                                                  |
| Rack names, shelf labels, other labels  | Done    | `RackShelfBulkPanel.jsx`, manual sections in `DesignerView.jsx`; e2e `manualLabels.spec.js`                                                                        |
| 4 x 4 cm on A4, and no 6 x 6 cm default | Done    | `customTemplate.js` keeps the 40 x 40 preset (`tsq`) and never substitutes 60 x 60                                                                                 |
| Light grey by default                   | Partial | the app workspace starts light grey (`initialAppTheme`); whether new label artwork defaults to light grey needs an owner check of what "default light grey" covers |

## ST-08: Library

| Requirement                                                        | Status  | Evidence                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fast search                                                        | Done    | Library search; e2e `ui-library.spec.js`                                                                                                                                                                                                                                                                                                                        |
| Sorting                                                            | Done    | `sortKey` in `LibraryView.jsx`                                                                                                                                                                                                                                                                                                                                  |
| Filters                                                            | Done    | filter rail in `LibraryView.jsx`                                                                                                                                                                                                                                                                                                                                |
| Adjustable rows                                                    | Done    | `density` setting in `LibraryView.jsx`                                                                                                                                                                                                                                                                                                                          |
| Bulk add                                                           | Done    | bulk actions in `LibraryView.jsx`                                                                                                                                                                                                                                                                                                                               |
| Per-unit edits and SKU preservation                                | Done    | `UnitEditor.jsx`; import keeps leading zeros (`tests/csvSafety.test.js`)                                                                                                                                                                                                                                                                                        |
| CSV validation                                                     | Done    | import reports field changes and row problems (`importUtils.js`, `ImportView.jsx`); since this batch the preview also names each product link it will not use (`refusedQrLinks`, `tests/importRefusedLinks.test.js`)                                                                                                                                            |
| Missing or malformed product URLs flagged, never silently replaced | Done    | import names refused links and never changes a saved link; the item editor warns on a bad link (`ItemModal.jsx`); the Library has a Bad link chip beside the categories (`hasBadProductLink`, `tests/libraryBadLink.test.jsx`, e2e `ui-library.spec.js`). An item with no link is not flagged, because its label can still carry a permanent QR link or its SKU |
| Correct URL mapping, including Chiopt 75 to 250                    | Blocked | no code or data in the repo names Chiopt; the mapping lives in the owner's Library data, so it needs that data                                                                                                                                                                                                                                                  |

## ST-09: QR

| Requirement                             | Status  | Evidence                                                                                                                                                                                            |
| --------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct product URL by default           | Done    | `qrIdentity.js`, `qrCheck.js`                                                                                                                                                                       |
| SKU kept visible as text                | Done    | `StickerRender.jsx` prints the SKU beside the code                                                                                                                                                  |
| Quiet zone, contrast and size checks    | Done    | `QrCodeSvg.jsx`, `BarcodeSvg.jsx` quiet zone; Free Design preflight thin-bar and quiet-zone warnings                                                                                                |
| Decoding checked in software            | Done    | `tests/printedCodesScan.test.js` prints and decodes jobs with ZXing and jsQR; since this batch it also decodes all 27 built-in templates that carry a QR, on A4 at 300 dpi and on a roll at 203 dpi |
| Real scanner decoding of printed labels | Blocked | needs a printer and scanner                                                                                                                                                                         |

## ST-10: Print pipeline

| Requirement                                     | Status  | Evidence                                                                                                                                                                  |
| ----------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Print queue                                     | Done    | `PrintView.jsx`; e2e `ui-print.spec.js`, `printQueueLocks.spec.js`                                                                                                        |
| A4 layout and pagination                        | Done    | `totalPages` and page navigation in `PrintView.jsx`; e2e `sheetOrientation.spec.js`                                                                                       |
| Thermal sizing and rolls (1, 2 or 3 across)     | Done    | roll lanes in `PrintView.jsx`; e2e `rollEstimate.spec.js`                                                                                                                 |
| Calibration                                     | Done    | `CalibrationPanel.jsx`, `CutterCalibration.jsx`                                                                                                                           |
| Mixed sizes                                     | Done    | see ST-07                                                                                                                                                                 |
| PDF and SVG export                              | Done    | PDF through Electron `printToPDF` (`electron/main.cjs`), SVG and 300 DPI PNG export for Free Design                                                                       |
| Duplicate print history warns, never blocks     | Done    | "printed before, review before printing" warning (`PrintView.jsx`); `jobHistory.js` informational warning                                                                 |
| Submitted jobs kept apart from confirmed prints | Done    | `jobHistory.js` statuses: submitted, then `printed`, `cut_confirmed`, `verified`, `applied` only on the operator's confirmation                                           |
| Preview matches output, no clipping             | Partial | preview and print share `StickerRender.jsx`, and Free Design preflight warns of cut-shape gaps; there is no automatic pixel comparison of preview against the printed PDF |
| Physical A4 and thermal prints                  | Blocked | needs the printer and the owner's approval                                                                                                                                |

## ST-11: Performance and stability

| Requirement             | Status | Evidence                                                                                                                                                                                                                                                               |
| ----------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bounded undo history    | Done   | Free Designer `maxSteps = 60`; Production history `slice(-50)`                                                                                                                                                                                                         |
| Renderer crash recovery | Done   | `ErrorBoundary.jsx`; Free Designer recovery slot                                                                                                                                                                                                                       |
| Safe file handling      | Done   | `electron/fileStore.cjs`; SVG sanitising in `freeDesignDoc.js`; Free Designer pictures capped at 5 MB (`FREE_IMAGE_MAX_BYTES`)                                                                                                                                         |
| Offline behaviour       | Done   | fonts bundled (`config/fonts.js`); QR resolves without network                                                                                                                                                                                                         |
| Large libraries         | Done   | the Library draws 100 rows and loads more on scroll or Show more (`renderLimit`, `LibraryView.jsx`); `tests/libraryPerformance.test.jsx` renders 1,000, 5,000 and 10,000 items and, since this batch, checks only 100 rows are drawn. It is paging, not true windowing |
| Debounced work          | Done   | Free Designer autosave waits on a timer (`FreeDesignerWorkspace.jsx`); Library search is deferred with `useDeferredValue` (`LibraryView.jsx`)                                                                                                                          |
| IPC input checks        | Done   | all 9 `ipcMain.handle` channels in `electron/main.cjs` check the sender (`isTrustedSender`, `electron/ipcGuards.cjs`); storage keys and values, print payloads, update preferences and install requests are each validated before use                                  |

## ST-12: 100-point UX audit

| Requirement                                  | Status | Evidence                                                                                                   |
| -------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| Structured audit with real defects and fixes | Done   | `docs/MI-REGISTER.md`: 11 fixed, 28 already done, 14 partly done, 7 open, the rest needing the running app |

## ST-13: Packages and hardware

| Requirement                        | Status  | Evidence                                                                                                              |
| ---------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------- |
| Mac ARM64 and Windows packages     | Blocked | `release-desktop.yml` exists; manual workflows `BABIN-MAC-FULL-CI` and `BABIN-WIN-STICKER` need the owner to run them |
| Launch, install and upgrade checks | Blocked | needs the installed app on a Mac and a Windows PC                                                                     |
| Physical printing and QR scanning  | Blocked | needs hardware; see `docs/PHYSICAL-ACCEPTANCE-CHECKLIST.md`                                                           |

## Suggested order for ST-02 onward

These are the Partial rows that can be worked on here, smallest risk first:

1. ST-02: list each page's loading, empty and error states, and check keyboard focus order.

The Blocked rows go into the owner approval packet (plan section 7, step 7).
