# Babin Sticker Studio — research-to-implementation roadmap

**Date:** 2026-12-11 | **Scope:** standalone Sticker Studio first; OS integration later | **Status:** V3 consolidated proposal; custom designer and second competitive research incorporated; prior read-only repository evidence

**Owner decision (2026-12-12):** Right-side design and production controls are the approved default, superseding all earlier left-control requirements. Global navigation stays on the left. Preserve responsive drawers, light-grey workspace and a visible Print action. Existing Library and Import sidebars are unchanged.

## Evidence and scope

Research supplied by the owner: BarTender/NiceLabel (governance), ZebraDesigner/Avery (editor and media), Sortly/Snipe-IT (asset identity and reprint), Odoo (contextual scanning), inFlow (real-data preview), Label LIVE (spreadsheet variables), Maestro (object controls), Brother/DYMO (media-aware simplicity), Zoho (barcode semantics), Canva (template discovery). This document adapts that research, not a fresh verification of vendor pricing or hardware availability.

Read-only repository evidence:

- [Sticker Studio package manifest](https://github.com/babindulal7/babin-sticker-studio/blob/main/package.json): React 19, Vite, Electron, QRCode, JsBarcode, CSV/XLSX, Vitest, Playwright, existing verify command.
- [Electron host](https://github.com/babindulal7/babin-sticker-studio/blob/main/electron/main.cjs): local persistence, trusted sender checks and print-window guards.
- [Queue add](https://github.com/babindulal7/babin-sticker-studio/blob/84e0c8a0b13867b26c6297798b170aedf940c3c9/src/utils/queueAdd.js), [queue sort](https://github.com/babindulal7/babin-sticker-studio/blob/84e0c8a0b13867b26c6297798b170aedf940c3c9/src/utils/queueSort.js), [job planner](https://github.com/babindulal7/babin-sticker-studio/blob/84e0c8a0b13867b26c6297798b170aedf940c3c9/src/utils/jobPlanner.js), [history documentation](https://github.com/babindulal7/babin-sticker-studio/blob/84e0c8a0b13867b26c6297798b170aedf940c3c9/docs/PRINT-BUNDLE-AND-JOB-HISTORY.md), [scan session](https://github.com/babindulal7/babin-sticker-studio/blob/84e0c8a0b13867b26c6297798b170aedf940c3c9/src/utils/scanSession.js), [OS unit import](https://github.com/babindulal7/babin-sticker-studio/blob/84e0c8a0b13867b26c6297798b170aedf940c3c9/src/components/import/OsUnitImport.jsx): existing implementation paths to extend; indexed excerpts may lag main. Verify actual status before editing.
- [OS package manifest](https://github.com/babindulal7/babin-rentals-os/blob/main/package.json): React 18.3, Supabase, Dexie, ZXing, local database/security gates and Playwright.

No current full-tree audit, exact-head CI or physical print run was completed. All tasks below are proposed acceptance targets, not assertions that features are missing.

## Non-negotiable product rules

- Standalone Studio remains usable without OS or internet. Do not rebuild existing features or remove user data.
- Light grey default workspace/background, controls on the right, clear print action; preserve intentional user overrides. Actual printable stock/background must be explicit, not accidentally filled with UI grey.
- Allow mixed label sizes, copies and bulk selection. Previously printed labels display information/warning only, never block printing. Impossible fit, unsupported media, invalid identity or corrupt jobs may block the affected output with actionable explanation; never silently omit labels.
- Preserve official logo, handwritten-style “Property of Babin Rentals” caption, existing approved sizes, location wording and templates; include asset, rack/shelf, box/case, warehouse/location, order and optional accessory/maintenance labels. Do not invent physical sizes or change approved copy without verification.
- One stable physical asset ID per unit, distinct from SKU and lot. One stable order QR per order; distinguish order, asset and location tokens. Reprints preserve identity. No private fields, secrets or implied authorization in public QR. Existing identifiers require compatibility mapping; never regenerate en masse.
- Print history distinguishes exported, submitted, cancelled, failed, unknown and physically verified; spool acceptance is not physical proof. Never auto-retry uncertain output. Staff can deliberately reprint.
- No merges, deployments, remote migrations, spending, new paid dependencies or production writes without explicit approval. Preserve Electron sandbox, IPC allowlists, OS RLS and lifecycle/finance gates. No changes to scanners deferred by owner before live rollout.

## Target structure

One versioned, framework-independent core: validated template schema in mm, typed binding/identity contract, canonical render tree, layout planner, print manifest, barcode rendering and output adapters. Keep React UI, Electron IPC, persistence and OS permissions in host applications. React 19 Studio versus React 18 OS makes a React-free core especially useful. Start with source extraction and contract tests; choose package/distribution mechanism only after repo audit. No new external registry or service required.

Studio owns editing and local printing now. OS later owns inventory, authentication, centralized audit and staff queue. UI/UX Skin provides visual shell/prototype only, not competing business rules or storage. Existing centralized history work must be reconciled before adding tables.

## Phase A — Standalone Studio (first)

| ID     | Work                                                                                                                                                                                                  | Acceptance evidence                                                                                                                              |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| ST-R01 | Inventory current main, draft/open PRs, fixtures, docs, dependency/security checks; reconcile existing ST-F01–04 work                                                                                 | Exact commit, feature matrix (verified/partial/missing), no duplicate PRs, actual test results                                                   |
| ST-R02 | Fix queue/print action regressions, multiple selections, copies and mixed sizes                                                                                                                       | E2E selected items and visible Print; all valid labels in manifest; duplicate warning non-blocking                                               |
| ST-R03 | Layout geometry: A4 full/partial sheet, margins, gaps, reserved cells, rotation only when allowed, roll lanes, cut marks optional                                                                     | No overlap/clipping; every label placed or reported; 100% actual-size calibration; mixed-size fixtures                                           |
| ST-R04 | Right-side controls, responsive preview, light grey UI, searchable library, status filters, sticky actions                                                                                            | Desktop and browser screenshots and keyboard/touch flows; no hidden Print button                                                                 |
| ST-R05 | Validate identity types, stable per-unit/order/location payloads, legacy compatibility, import preview and mapping                                                                                    | SKU vs asset ID tests; QR/text resolve from same field; duplicates and invalid import detected; no data destruction                              |
| ST-R06 | Extend current editor incrementally with full custom sticker creation, shape/size selectors, manual numeric entry and rich text editing (see ST-R06A–F and ST-C01–12 below); draft/published versions | Save/reload exact geometry; backward migration fixtures; 100 distinct assets bind correctly; old jobs unchanged                                  |
| ST-R07 | Canonical PDF/SVG, preview and print consistency; reuse current pipeline before adding libraries                                                                                                      | Vector output where supported; exact mm page bounds; quiet zones; test real libraries (not stubs) and export parity                              |
| ST-R08 | Local history/job manifest, reprint, failed/cancelled/unknown states, backup and restore                                                                                                              | Append-only attempt records, immutable snapshots, no false printed success, duplicate print warning only                                         |
| ST-R09 | Offline/local persistence, safe recovery, validated import/export and storage migration                                                                                                               | Restart during queue/save; corrupt file handled; existing settings/data restored; no automatic physical reprints                                 |
| ST-R10 | Physical pilot and print quality                                                                                                                                                                      | 20–50 representative labels on existing equipment; actual media/dimensions, two phones where available, USB scanner if available; owner sign-off |

ST-R10 is not automatable end-to-end without real hardware. Record printer model/DPI, media, dimensions, driver scale, test scans, adhesion and observed failures. No new purchase required for initial A4 pilot. Confirm thermal printer models/languages before enabling native output. Do not assume ZPL first if existing device uses TSPL or a driver.

## ST-R06 — Custom Sticker Designer (expanded requirements)

Provide a **Create custom sticker** action independent of inventory selection, alongside the existing asset-bound designer. Users can create labels from scratch, modify a preset, or duplicate an existing template. Reuse the current editor where possible; audit before choosing a new rendering library. All primary controls remain in the collapsible right panel; the central workspace shows live preview with a light-grey surround.

| ID      | Feature                           | Required behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ST-R06A | Shape selection                   | Rectangle, rounded rectangle (editable corner radius), square, circle, oval and custom polygon (advanced); distinguish sticker outline from decorative shape objects. Select an outline from visual thumbnails and update preview immediately.                                                                                                                                                                                                                                                                           |
| ST-R06B | Size selection and manual numbers | Preset selector and Custom option; editable width and height in mm, diameter for circle, linked sides for square, optional aspect lock for rectangle/oval, numeric inputs with decimals, stepper and direct typing. Also enter corner radius, position X/Y, rotation, margins, gaps and copies numerically. Validate against stock/printer profile and reject non-finite, zero or negative dimensions without losing the draft.                                                                                          |
| ST-R06C | Manual text and number entry      | Add editable free text, numeric identifiers (preserve leading zeros), custom prefixes/suffixes, optional start/end/increment and zero-padding for serial batches, quantity and live examples. Support multiple independent text objects and multiline labels, with manual or approved inventory-field binding. Manual labels do not create or overwrite OS asset identities.                                                                                                                                             |
| ST-R06D | Text editor and shape objects     | Font family (approved installed/embedded fonts), font size, weight, italic, underline, color, left/center/right alignment, vertical alignment, line spacing, letter spacing, rotation, text box sizing and overflow warnings. Add rectangles, rounded rectangles, circles, ovals, lines and optional polygons as separate objects; edit fill, stroke, stroke width, opacity, layer order and lock. Add logo/image, QR and Code 128 using existing validated generators.                                                  |
| ST-R06E | Editing and templates             | Drag/resize/rotate on canvas, numeric editing, zoom, mm ruler/grid, snap, multi-select, duplicate/delete, align/distribute, undo/redo, layer list, save as template, duplicate, and recall custom sizes. Preserve existing templates and per-label overrides; keep design controls on the right and Print visible.                                                                                                                                                                                                       |
| ST-R06F | Output and safety                 | Queue several designs, shapes and sizes together; choose A4, partial sheet or compatible thermal profile; preview actual outline, quantities, cut lines (optional) and placements. Shape geometry must survive save/reload and PDF/SVG/print rendering. Reserve bounding boxes with safe gaps unless a validated contour-aware nesting algorithm exists. Standard printers print artwork, not physically cut arbitrary shapes; use matching pre-cut stock or manual cutting. Keep background/bleed and cut lines opt-in. |

### Suggested size presets (editable, not a replacement for existing approved stock)

- Rectangle: 25 × 15, 40 × 20, 50 × 25, 70 × 35, 100 × 50 mm.
- Square: 20 × 20, 30 × 30, 50 × 50 mm.
- Circle: 20, 25, 30, 50 mm diameter.
- Oval: 40 × 20, 50 × 25, 70 × 35 mm.
- Custom: manually enter any positive dimensions within verified media limits; profile-specific limits apply. Remember user-defined presets without modifying existing ones.

### Designer workflow

Create custom sticker → select outline → select preset or enter dimensions → add manual text/numbers or inventory bindings → style and position objects → set copies/optional sequence → preview → save template and/or add to queue → print/export. Show selected shape, physical size, total copies and overflow/quiet-zone warnings. A manual label can be printed without an inventory item; an inventory-bound label must retain its verified identity.

### Custom designer acceptance tests

- Create and reload a 47.5 × 23.5 mm rectangle, a 30 mm circle and an oval; all geometry and typography survive reload and export.
- Changing circle diameter updates both axes; square sides remain equal; switching shape preserves compatible objects and reports any overflow.
- Enter `0007` as a manual number and create a sequence `BR-0007` through `BR-0010`; preserve leading zeros, preview exact values and print exactly the requested count. Reject invalid sequence ranges/quantities and do not silently reserve or mint asset IDs.
- Edit multiple text objects independently, including multiline text, Unicode/Nepali characters with supported fonts, alignment and rotation; verify preview/export consistency and font fallback warnings.
- Mix rectangle, circle and oval labels of different sizes in one compatible A4 job; every label appears in manifest or is explicitly reported unplaced; no clipping or overlap.
- Validate rectangular QR/barcode quiet zones inside curved outlines; prevent invalid machine-readable output with actionable error. Previously printed warnings remain non-blocking.
- Save a customized template, duplicate and edit it without changing the original or historical jobs. Verify backward compatibility and desktop/tablet/mobile controls.
- Test print at actual size on matching stock; report manual cutting or incompatible pre-cut media rather than claiming the printer cuts shapes.

The shared core must eventually expose these same shape, size, text and sequence contracts to OS Sticker Station, while keeping OS inventory identity and authorization authoritative. No new paid dependency or hardware is required to implement this scope.

## V3 — Second competitive research: selective adoption

This section extends and cross-references existing tasks; it does not authorize a rewrite or imply that these capabilities are all missing. Keep the previous custom shape, manual size, numeric and text editing requirements. Adopt interaction patterns, not competitor branding or proprietary code. Source references are owner-supplied research and vendor links, not a new independent verification or price survey.

### Product modes and navigation

- Inventory labels: select existing assets, products, locations, cases or orders; bind allowlisted fields, retain authoritative identity. One per physical asset by default when tagging serialized equipment.
- Custom labels: start blank or duplicate a template; arbitrary supported shape, exact manual dimensions, free text, numbers, logo, artwork and optional QR/barcode. No inventory required; do not mint official IDs.
- Batch data labels: import a spreadsheet or enter/paste a table manually. Map columns, preview real rows, select rows and copies, generate deterministic sequence values. No automatic import into inventory; no identity collision overwrites.
- Two entry experiences: Quick Print for operators, Advanced Designer for editing. Shared canonical template, layout, print manifest, preview and output pipeline. No duplicate editors or navigation dead ends.
- Preserve the right-side control layout: collapsible sections for Data, Objects, Style, Layout, Layers, Media. Center canvas or sheet/roll preview; top compact undo/redo, zoom, preview controls; sticky visible primary print action. Use a collapsible right properties inspector; keep global navigation on the left. On mobile use collapsible drawers, no hidden actions. Use light grey as default visual style; printable background stays explicit and editable.

### Adoption work packages (subtasks, not separate release gates)

| ID     | Parent         | Priority | Competitive pattern                                | Implementation / acceptance                                                                                                                                                                                                                                                                                                      |
| ------ | -------------- | -------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ST-C01 | ST-R04/R06     | P0       | inFlow / Sortly: quick vs advanced                 | Quick Print from inventory or local library without opening designer; advanced edit uses same template and queue; blank custom mode independent of inventory.                                                                                                                                                                    |
| ST-C02 | ST-R06/R07     | P0       | inFlow: real-data preview                          | Select actual permitted record or imported row; previous/next, missing field fallback, longest text and widest glyph stress samples; highlight overflow, show actual final values; test at least 100 varied records and no cross-row data leakage.                                                                               |
| ST-C03 | ST-R05/R06     | P0       | Label LIVE: spreadsheet merge                      | Reuse CSV/XLSX import. Map headers with sample preview, preserve IDs as strings/leading zeros, validate missing/duplicate columns, skip or report bad rows explicitly. Paste/manual table entry, per-row copies, filtering. Never execute spreadsheet formulas or imported code; sanitize CSV exports against formula injection. |
| ST-C04 | ST-R06/R08     | P0       | Avery: Edit All / Edit One                         | Template edits update unoverridden instances; per-instance overrides do not mutate template or other labels; reset overrides and show badge/count. Protect bound official identity fields and machine/human-readable agreement. Prior print snapshots unchanged.                                                                 |
| ST-C05 | ST-R02/R03     | P0       | Sortly / Avery: sheet navigator                    | Select one/many sizes, shapes, instances and quantities; full sheet preview with page thumbnails, used-cell selection for pre-cut sheets and reserved regions for validated full-sheet layouts; never overlap or silently drop a label.                                                                                          |
| ST-C06 | ST-R06         | P1       | Maestro / ZebraDesigner: precise object controls   | Reuse existing editor; add missing layer/object list, lock/hide, duplicate, group/ungroup, snap/grid/rulers, align/distribute, numeric X/Y/size/rotation; keyboard shortcuts and undo/redo. Test save/load and output parity.                                                                                                    |
| ST-C07 | ST-R06         | P1       | Canva / Brother: template discovery                | Searchable thumbnails with purpose, dimensions, shape, media, last updated; blank or duplicate, favorite/default, archive and test print. Include approved Babin logos/caption. Optional lines, table-like layouts and reusable brand blocks; avoid expanding into a general design suite.                                       |
| ST-C08 | ST-R05/R07     | P0       | Zoho / Loftware: barcode data semantics            | Separate symbology and encoded source selectors; default QR or Code 128 for internal IDs. Use validated existing generators; enforce required format/check digits for EAN/UPC only if enabled and genuine source identifier exists. Warn on text overflow; prevent invalid codes/quiet zones. No fabricated GTINs.               |
| ST-C09 | ST-R02/R03/R07 | P0       | DYMO / Zebra / Label LIVE: print setup             | Media profile, label dimensions, page/roll, orientation, margins/gaps, DPI where known, copies strategy and sheet start; distinguish quantity vs serialized physical units; exact-size preview, PDF/system print and clear fallback. Direct thermal only for verified language/device, no new purchase.                          |
| ST-C10 | ST-R06/R08     | P1       | BarTender / NiceLabel: reusable approved documents | Immutable template versions, draft/publish/archive, test print, duplicate, current version pointer, job manifest; local standalone workflow without inventing authentication; OS role enforcement later via existing authorization.                                                                                              |
| ST-C11 | ST-R06/R07     | P2       | Label LIVE / BarTender: conditional fields         | Structured, allowlisted rules for missing data, show/hide elements, fixed formatting, derived display strings, dynamic images only from approved local assets, not arbitrary scripts/HTML/network fetch. Stable deterministic render snapshot and tests for malicious imports.                                                   |
| ST-C12 | ST-I03/I04/I06 | Later    | Odoo / NiceLabel: operational printing             | OS inventory/receiving event may suggest or enqueue labels after authorized human confirmation; idempotent queue, no auto-physical print or booking mutation, scoped staff permissions and centralized audit; feature gated until owner approves.                                                                                |

### Real-data field policy

Default inventory palette: equipment name, product SKU, asset ID, approved serial number, location/rack/shelf, case ID, company name, approved logo, QR and Code 128. Allow manual text, user-defined columns and generic artwork for standalone labels. Rental price, acquisition price, customer/booking details and financial/internal notes are excluded from OS asset labels and data projections by default. Do not adopt retail price-tag workflows simply because competitors have them. Any future price-label category requires explicit product/privacy approval. Allow only approved public-safe order identifiers/links and authorized field projection; QR does not grant access. Expose batch/lot/expiry only when a real inventory model exists and a legitimate use is approved. Preserve asset vs SKU vs lot semantics and existing identifiers.

### Print quantity modes and edit semantics

- One label per selected asset/row; fixed copies per item; per-item quantities; sequential unique manual labels; quantity-based labels only for non-serialized stock when explicit. A duplicate physical label never creates a second inventory asset.
- Preview selected items, total label copies, sheets/roll length estimate, issues and print attempt status. Print action must stay visible for valid nonempty selections. Duplicate-print warning never blocks output; geometry/code/unsupported-media failures must be actionable and explicit. Never pretend unsupported combinations are printable.
- Single-label design preview is separate from sheet/roll layout; offer both without losing selection. Use representative real data and test extreme values. UI zoom must not change output dimensions.
- For instance overrides, allow non-identity text/style and approved data substitutions; preserve immutable template version plus override snapshot in job history. Changing the actual asset identity means selecting a different verified asset, not overwriting the identifier.

### Incremental acceptance fixtures

1. Paste 5 manual rows with leading-zero codes and unequal copy counts; import equivalent CSV/XLSX; verify identical manifest, no row swaps and no formulas executed.
2. Preview first/last/longest/missing-field assets, validate overflow and fallback; print batch without mixing assets or exposing restricted data.
3. Edit one instance, then template-wide style; verify override scope, reset behavior, save/reload and immutable previous jobs.
4. Select several sizes/shapes and partially used media; inspect all placements and page counts. Reject impossible placements with reason; never block merely for previous printing.
5. Select Code 128 with a valid alphanumeric internal ID and QR with approved token; test unsupported/invalid EAN/UPC input if enabled. Scan rendered symbols back and compare with expected manifest (real library, no stubs).
6. Exercise Quick Print, Custom Designer and Batch Data on desktop/tablet/phone browsers and available Electron platforms, keyboard and touch. Confirm exact same geometry and manifest from all entry points. Physical proof remains ST-R10.
7. Reprint an old template version after editing; verify old snapshot, new print attempt and unchanged asset identity. Export/import templates with schema/version validation.

### Defer or reject

No enterprise RFID, arbitrary HTML/CSS/scripting, external database credentials in templates, automatic unattended physical printing, regulatory/GS1 rollout without demand, paid printer bridges, competitor subscriptions, speculative pricing or retail workflows. Evaluate a new canvas library only after identifying a measured gap in the existing editor; prefer existing barcode/import/print dependencies. Advanced conditional rules and tables are optional after core print reliability. No additional spending, deployment, merging or remote database migration is authorized by this document.

### Vendor references (from supplied research)

- [inFlow](https://www.inflowinventory.com/), [Label LIVE](https://label.live/), [Avery Design & Print](https://www.avery.com/software/design-and-print/), [Sortly](https://www.sortly.com/)
- [Maestro](https://www.onlinelabels.com/maestro-label-designer), [ZebraDesigner](https://www.zebra.com/us/en/software/printer-software/zebradesigner.html), [Brother P-touch](https://www.brother-usa.com/apps/label-makers-printers/ptouch-label-editor-software), [DYMO](https://www.dymo.com/user-guide.html)
- [Zoho Inventory](https://www.zoho.com/us/inventory/), [Odoo](https://www.odoo.com/), [BarTender](https://www.bartendersoftware.com/), [Loftware](https://www.loftware.com/), [Canva](https://www.canva.com/create/stickers/), [gLabels](https://glabels.org/)

## Phase B — shared core and OS bridge (after Studio acceptance)

| ID     | Work                                                                                               | Acceptance evidence                                                                                                                      |
| ------ | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| ST-I01 | Extract pure, versioned modules from accepted Studio implementation                                | Same golden fixtures in React 18 and 19 hosts, no desktop-only imports                                                                   |
| ST-I02 | Define allowlisted inventory projection and versioned manifest; reuse existing OS export/import    | Round-trip synthetic assets, stable identity, no prices/customers/private data or service credentials                                    |
| ST-I03 | Reconcile existing OS print history/queue/sync draft PRs; propose additive schema only if required | Migration plan and rollback, RLS role allow/deny tests, idempotency, append-only events, no live migration                               |
| ST-I04 | Integrate OS Sticker Station UI using approved templates, bulk selection, warnings and preview     | Desktop/tablet/mobile responsive acceptance; print jobs delegated safely to browser or local app                                         |
| ST-I05 | Central history sync and offline conflicts                                                         | Duplicate sync idempotent; unknown output not retried; local job data retained; server validates actor and scope                         |
| ST-I06 | Contextual scans (later, gated by owner) and minimal public resolver if needed                     | Existing ZXing used; cross-context rejection, server authorization, booking lifecycle unchanged; no automatic checkout from untrusted QR |
| ST-I07 | Optional thermal adapter for verified device only, then additional formats                         | Real device proof; DPI/media/language checks; fallback PDF; no paid bridge unless separately approved                                    |
| ST-I08 | Staging acceptance and release handoff                                                             | Exact-head CI, independent review, rollback and data preservation evidence, owner approval before release                                |

## UI rules

Desktop: left collapsible global navigation, central canvas/page preview, right collapsible design and production settings with contextual selection/queue summary. On smaller screens use drawer and sticky actions, no permanently visible inspector on narrow screens. Main views: Library, Designer, Print Queue, Print History, Templates, Printer/Media Settings. Owner decision (2026-12-17): the menu has four entries, Library, Designer, Print Queue and Production. Print History and Verify are tabs of Print Queue, and Import opens from the Library. Display selected count, total copies, sheet count, media and reprint warnings. Separate UI theme from physical stock. Provide fit-to-view for preview, Actual Size guidance for printing. Avoid small controls and hidden actions.

## Print contract

Template version, entity type (including standalone manual label), opaque reference or approved legacy code where applicable, human-readable identifier, allowed fields, outline geometry, dimensions mm, text/object geometry and styles, resolved sequence values where applicable, quantity, media profile, normalized placements, render hash and attempt ID. Separate logical job and physical attempt. Resolve all fields once into a snapshot; record only minimal data. Validate QR/code symbology, quiet zones, DPI conversion, overflow and unsupported printer language. Any deliberate reprint gets a new attempt, not a new asset ID.

## Verification procedure for coding agent

1. Read current branch, PRs and docs; do not blindly start new work. Produce audit mapping existing code to this roadmap.
2. Use an isolated branch or existing relevant draft PR. Keep changes small and reversible; preserve old templates and backups.
3. Studio: run `npm run verify` and `npm run test:e2e` in provisioned environment; validate installed real barcode packages, Electron IPC security and Windows/macOS paths as available. Record exact SHA and actual results. OS: existing gates and Playwright, RLS and lifecycle tests with synthetic/local data only.
4. Record tests not run and why. Browser screenshots are not proof of physical printer output; owner validates hardware pilot. Never mark a skipped/failing check green.
5. Independent review before merge consideration. No merge, deploy, live DB change or paid service without approval. Keep PR description with evidence and rollback.

## Definition of done

Standalone: reliable mixed-size and mixed-shape bulk print, three creation modes, real-record preview, spreadsheet/manual table merge, scoped template/instance edits, custom dimensions and manual text/number editing, persistent templates and history, safe identity, export parity, passing available exact-head automated checks and owner physical pilot. OS integration: accepted shared rendering contract, inventory-authoritative data, role-protected staff queue/history and no regressions in existing booking or security rules. Public resolver, native thermal formats, advanced editor libraries and new hardware are optional, not MVP dependencies.
