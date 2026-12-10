# Legacy workflow recovery

Reference: uploaded Sticker/BabinRentals-StickerApp.jsx, lines 1187–1223 (bulk and row templates), 1661–1679 (designer), 1850–1954 (queue sort/zoom), 2536–2544 (A4/A3). Source inspected without execution. Restores left controls, library batch sizes with independent quantities and persistent per-item preferred sizes, explicit numbered inventory vs same-SKU copies, stable view-only sorting, inventory quantity shortcut. Existing quick queue defaults remain numbered. Local batch input is atomic/idempotent and capped at 10,000 total queued labels for responsive validation; actual print planner remains unchanged. OS unit tags retain authoritative flow. Future work: fit-to-preview and PDF accessibility; A3 across all media, calibration, geometry, PDF and printer capabilities; old 35x18 and 60x22 as separately versioned presets only after actual media confirmation. Avoid copying old unvalidated inline SKU edits, fallback-to-all template selection or legacy monolithic print pipeline. Physical printer acceptance separate.

Added fit preview/page and reset zoom, plus a direct desktop PDF action using existing bundle geometry/artwork validation. The export snapshots artwork before asynchronous history/PDF operations, records a checksum note, and does not mark any label printed. PDF export needs native desktop printer-PDF support; browser printing continues via browser dialog. A3 and legacy size presets remain separate future work after stock and device acceptance.

## Library workflow follow-up

Category filters combine the standard list and actual imported categories, case-insensitively. Quick edit allows only name/category/quantity on local equipment and does not mutate the SKU or queued artwork. Explicit saved bulk defaults persist the chosen size list and quantity mode using checked reads; existing invalid or unreadable preferences are not overwritten. A separate inventory-quantity-as-copies mode preserves the same asset SKU per size (distinct from numbered units). Hidden filtered selections are visible and removable. No OS unit metadata changes or migration. Physical printer testing remains separate.

## Print Queue workflow follow-up

Thumbnails (first 100 queue rows; toggle off), typed quantities with explicit per-slot bounds, editable starting number and padding for unrecorded ordinary local rows; existing SKU prefixes retained. Select rows, labels from current page or individual labels, and preview a newly packed selected-label job. Original queue retained, only selected keys submitted to history. Scope resets on queue edits or paper changes; selection not available for cutter/part-used sheet layouts or history reprints. This is repacking, not exact original page reproduction. No OS identity relaxation. Native physical printer verification remains separate.

## Legacy migration (preview-first)

Accept legacy storage JSON containing br_items and optionally br_queue (arrays or JSON-encoded arrays), or read existing local keys explicitly. Add-only inventory, duplicate SKU/ID review, no OS records or fabricated history. Old printed flag stored as unverified legacyPrintedClaim. Per-template dimension mapping is explicit; incompatible or unknown presets, smart-size quantities above seven, variants and numbering are held. Queue optional and regenerated as current artwork, never silently copied. Existing SKU conflicts are held rather than linked. Safety snapshot before applying; no automatic startup migration. Exact original archive bytes were not readable in this turn; actual archive-specific fixtures and real saved data acceptance remain pending. Separate older JSX confirms different legacy dimensions, making automatic mapping unsafe. Existing browser tests scoped to visible queue rows after addition of collapsed selective labels, preserving assertions.

## Preview navigation

Shared preview-only navigation hook: automatic fit on viewport resize and selected dimensions; manual zoom disables auto-fit; F fits, 0 resets, +/- zoom on focused canvas; PageUp/PageDown navigate print pages. Desktop drag with pointer capture pans overflowing canvas; touch and pen retain native scrolling and system zoom shortcuts are not intercepted. Left-side page jump and zoom controls retained. Roll preview uses generated SKU, not base SKU. Neither print staging nor actual geometry changes. Two prior OS browser assertions targeted duplicate thumbnail text; now they target the actual row SKU. Latest full CI must pass before verification. Legacy migration remains synthetic-only.

## Optional smart-size distribution

Inspired by prior review of legacy 7-step behavior, not a byte-for-byte recreation. New opt-in Designer mode uses current rectangular preset ladder, up to three tiers, first two capped at seven, remainder at last tier. Never increases either physical dimension, never changes total, and excludes specialized templates, numbered copies, multi-select and OS unit tags. Explicit review binds to item identity, artwork options, total and exact plan; any change invalidates it. Both actions queue only. Small totals use ordinary local copies. Existing library batch identity and media validation retained. Legacy dimensions remain separate; physical acceptance pending.

## Paper and stock follow-up

A3 (297 x 420 mm) uses its own paper dimensions, stock family slots, saved printer correction, calibration sheet, page preview and generic mm-based print/PDF/cutter pipeline. A3 media requires compatible physical hardware; never assume an A4 printer can feed A3. Margin and gap controls are left-side, per-job overrides, with profile defaults maintained. Switching paper resets used-sheet geometry. Active calibration IDs must belong to the requested printer kind. No old template IDs or dimensions changed; legacy production sizes remain held pending exact original dimension verification, scan/artwork validation and stock acceptance. Physical A3 PDF/driver/cutter acceptance remains separate.

## Consistency pass

Library filters, export actions and selection actions share a left inspector; size selection replaces filter content, preserving selection and table. Library has a compact count header and independently scrolling table; phone filters collapse. Import upload sources sit left of spreadsheet workflow. Settings uses left section navigation and responsive fields; phones retain labeled navigation. Theme-aware overlays replace hardcoded dark surfaces. Row-local equipment actions remain beside equipment. A3 backup count regression updated to include two new media profiles. No artwork or geometry changes.

Production Dimensions and Costs now use left input panels and right results on wide screens. Placement separates the metadata and marker-coordinate controls from the reference-photo canvas, retaining explicit physical application confirmation. All three stack at narrow widths, with compact section navigation. Synthetic custom geometry proof includes A3/Letter paper previews; it remains strictly read-only. No changes to label rendering, history or printing permissions. Browser regression coverage added; pending CI.

## Verified original archive — 2026-12-10

Read-only extraction of the uploaded 258,711,389-byte `Sticker(1).rar` via libarchive; no bundled application, executable, dependency or script was run. Exact source `Sticker/BabinRentals-StickerApp.jsx` (172,621 bytes, 2,657 lines), SHA-256 `eb592f6ec4f5f167d3f8497743f05b7892b8ea01539982422036b343ed0ffd3b`; original `Sticker/Sticker size.md` SHA-256 `0ad1bc94e2a69d586c6eabc5e9ef6ffa3eb90a34fc9c035d4738e629e09694f7`.

Source lines 44–53 confirm eight original templates:

| Legacy ID | Original width × height (mm) | Bleed / safe inset (mm) | Current geometry |
| --------- | ---------------------------- | ----------------------- | ---------------- |
| t1        | 32 × 10                      | 1 / 1                   | 32 × 10          |
| t1l       | 45 × 15                      | 1.2 / 1.4               | 45 × 15          |
| t2        | 35 × 18                      | 1.2 / 1.5               | 38 × 19          |
| t2l       | 45 × 25                      | 1.4 / 1.8               | 45 × 25          |
| tc        | 98 × 15                      | 1.2 / 1.6               | 98 × 15          |
| t2m       | 60 × 22                      | 1.6 / 2                 | 62 × 29          |
| t3        | 70 × 30                      | 2 / 2.5                 | 70 × 30          |
| t4        | 100 × 45                     | 3 / 4                   | 100 × 45         |

The two changed sizes are selectable in Production > Dimensions as synthetic read-only proof candidates. Legacy migration shows the source reference but requires an explicit exact mapping, because other old releases may differ. Existing template IDs, production artwork, queue, history, identity and stock rules remain unchanged. Geometry proof uses current rendering and safe-area rules, not a recreation of old artwork. No physical stock or scan test performed. Before enabling production: separately version any new presets; validate label rendering, actual QR scan quality, die-cut roll fit, calibration, A4/A3 nesting, PDF/cutter geometry and legacy history compatibility. New unit/browser coverage added but exact-head CI remains blocked by branch divergence. This supersedes only the earlier statement that the original archive could not be reopened.
