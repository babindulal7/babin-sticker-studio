# Design Studio audit — findings

Baseline: `main` @ f621d49 (worktree, read-only) and built apps at `:4400` (main) and `:4401` (PR #92, d60d2e2). Audit only; nothing was fixed. Synthetic data only.

How the evidence was made
- `harness.entry.jsx` + `build.cjs`: esbuild bundle of the real `StickerRender`, `LayoutArtwork`, `tokens.ts`, `textFit.js` etc. from the worktree, with the embedded sticker font and UI font injected and awaited before measuring.
- `run-grid.cjs`: renders 666 stickers at 6 px/mm, deviceScaleFactor 2. For each text node it measures font size in mm, the DOM Range box against the label frame and the nearest clipping box, ellipsis and line clamp. It also records logos, QR boxes and TypeBadge count, and runs the app's own `markShortenedText` on every label.
- `analyze.cjs`: writes `coverage-matrix.csv` (set, cell, w, h, min text mm, SKU mm, SKU lines, name mm, truncation, cut-by-frame mm, icon, logo, QR, app warnings, verdict).
- `ui2.cjs`, `ui3.cjs`: Playwright drive of the real Designer on both builds.
- Proof images: `fable-audit/FABLE_DESIGN_STUDIO_PROOFS/`. A red caption means a check failed.

Measurement notes
- "CUT-Y" on a clamped name in the sheet captions is the hidden overflow of a line-clamped box, the same event as "CLAMPED"; it is not ink outside the label.
- Sizes are CSS font sizes converted to mm (cap height is about 0.7 of that).
- No label in the 666 had a truncation that `markShortenedText` missed. What the app does not see is text that shrinks instead of being cut (DSA-02), and frame-clipped non-shrinking text (DSA-05).
- Visual review limits: sheets 01, 10 and 14 and one UI screenshot were viewed; the other sheets were checked through measurements only.

## 1. Template / shape / size inventory (tokens.ts:203-368)

| ID | Name | W x H mm | Shape | Size card | Code by default* | Category icon drawn |
|---|---|---|---|---|---|---|
| t1 | Micro Tag | 32 x 10 | rect | More sizes | none (QR if "code on small labels") | never |
| t1l | Mini Equipment | 45 x 15 | rect | "Small accessory" | none | not seen in any tested mode (QR/none/barcode) |
| t2 | Compact Tag | 38 x 19 | rect | More sizes | none | not with QR/none; barcode path by code reading only |
| t2x | Equipment Tag | 51 x 25 | rect | "Lens / monitor" | QR | only with barcode or non-auto QR size (by code; observed on t3 and t2m) |
| t2l | Medium Square (it is a 45 x 25 rectangle) | 45 x 25 | rect | More sizes | QR | same as t2x |
| tc | Cable Wrap Flag | 98 x 15 | rect, fold | "Cable" | none | never |
| t2m | Standard Roll | 62 x 29 | rect | More sizes | QR | same as t2x (barcode observed) |
| t3 | Studio Flagship | 70 x 30 | rect | "Camera / light" | QR | same as t2x (QR size Large observed) |
| t4 | Flight Case / Gear | 100 x 45 | rect | "Case / big kit" | QR | always (not on manual labels) |
| tp | Hidden Property Tag | 32 x 10 | rect | More sizes | never | never |
| tq | Prep Check Tag | 51 x 25 | rect | More sizes | never | never |
| tsq | Square 40 mm | 40 x 40 | square | "Square" | QR | never with QR/none |
| tcr | Round 30 mm | 30 dia | circle | "Round" | QR | never |
| tov | Oval 51 x 25 | 51 x 25 | oval | "Oval" | QR | never |

*`resolveCodeType` (tokens.ts:650-665): labels 19 mm high or less print no code unless Settings "code on small labels" is on.

Owner's wanted presets

| Wanted | Built-in | Library custom (customTemplate.js:9-11, 45–120 x 25–100) | customDimensions.js:29-40 (20–120 x 5–300; rect/rounded/cable) | Production Smart proof (SmartStickerProof.jsx:95, 10–120 x 8–100) | Printable today |
|---|---|---|---|---|---|
| 20x20 | no | no (w<45) | yes | yes | no |
| 25x25 | no | no | yes | yes | no |
| 30x20 | no | no | yes | yes | no |
| 40x25 | no (nearest 38x19, 45x25) | no | yes | yes | no |
| 40x40 | **yes (tsq)** | no | yes | yes | yes |
| 50x25 | no (51x25 t2x) | yes | yes | yes | no (preview only) |
| 50x30 | no | yes | yes | yes | no |
| 60x20 | no | no (h<25) | yes | yes | no |
| 75x50 | no | yes | yes | yes | no |
| 100x60 | no | yes | yes | yes | no |
| 100x40 | no (100x45 t4) | yes | yes | yes | no |
| 150x70 | no | no (w>120) | no | no | **impossible everywhere** |
| circle 20 / 25 / 40 | no | no (<45) | no circle shape | yes | no |
| circle 30 | **yes (tcr)** | no | no | yes | yes |
| circle 50 | no | yes | no | yes | no |
| imperial presets | none | | | | not implemented |
| mm / cm / inch display | mm only | | | | not implemented (no inch/cm code in `src`) |

Custom sizes are preview-only: `jobPlanner.js:413-414` refuses them ("Custom label output is not enabled"). Limits for the Library and Production screens are from code; those screens were not driven.

## 2. Requirement table

| Req | Verdict | Evidence |
|---|---|---|
| A. Branding | **PARTLY** | Logo present on 14/14 templates in the default path. A custom logo that fails to load falls back to the built-in logo (`11-logo-failures.png`, StickerRender.jsx:210,228). No logo-to-text fallback (comment at :329 forbids it). "Hidden" leaves no logo and no "Babin Rentals" text on 62x29 barcode (DSA-03); no warning or print block found. In the QR/text-only grid "Hidden" removed the logo in 1 of 28 template/code cells (DSA-04). "Top bar" equals "Left". An extreme-aspect custom logo shrinks to a sliver, no warning (DSA-09). |
| B. Category icons | **NOT MET** | `05-categories-p*.png`: t3 0/21 categories, t2x 0/21, t4 21/21, same for QR and text-only. The editable-layer path never draws it; #93 reproduced (DSA-01). |
| C. Background grey, QR white | **NOT MET (conflict)** | `DEFAULT_SETTINGS.defaultTheme = "light"` (tokens.ts:471); `STICKER_THEMES.light.bg = "#FFFFFF"` (StickerRender.jsx:34); measured `rgb(255,255,255)`. Black `#000000` and yellow `#F5C542` are the only others. QR sits in a white box (0.3 mm black frame on white/yellow). |
| D. SKU exact and readable | **PARTLY** | Exact: 0 of 666 cut or ellipsised in the standard renderer. Readable: no floor, no warning, down to 0.56 mm (DSA-02). The layer path breaks SKUs mid-token (DSA-06). |
| E. Sizes and shapes | **NOT MET** | See inventory; DSA-10. |
| F. Fit | **PARTLY** | Names fit or clamp at ≥1.8 mm with an app warning, except fixed sub-1.8 mm names on t1 (1.45), t1l/t2 (1.75), tcr (1.45). DSA-05, DSA-07. |
| G. Designer editing | **PARTLY** | Control table below. |
| H. Families | **PARTLY** | Equipment; rack/shelf (8 presets); cable (tc); case (preset + contents list on t4); checklist (tq "PREP CHECKED"); property tag (tp); branding (4 presets); repair/inspection/fragile and others (28 "Other" presets). DSA-13. |
| I. One geometry contract | **NOT MET** | DSA-12. |

## 3. Findings

Priorities: P0 wrong SKU/QR or data loss; P1 mandatory identifying content missing or broken print/geometry; P2 significant usability; P3 polish. Counts: P0 0 · P1 5 · P2 6 · P3 4 · IDEA 1.

Note: these DS-* IDs come from this audit run and do not match the DS-* IDs in `fable-audit/FABLE_FINDINGS.md`. They must be reconciled before the register is final.

### DSA-01 — Category icon and word missing from most equipment labels, and always from layer-edited labels (issue #93)
- P1 · requirement gap · f621d49, same on d60d2e2 · confidence high
- Repro A: Designer → Camera item → "Camera / light · 70×30", QR. Preview text `Sony FX3 Body | CAM-FX3-01 | babinrentals.com`, 0 badge SVGs. Switch to "Case / big kit · 100×45": `CAMERA` and the icon appear.
- Repro B (#93): 100×45, QR → tick "Customize layer layout for this size". Before: `CAMERA | Sony FX3 Body | CAM-FX3-01 | PROPERTY OF BABIN RENTALS | IF FOUND, PLEASE CALL | 9712052571 · babinrentals.com`, icon 1. After: `Sony FX3 Body | CAM-FX3-01 | Property of Babin Rentals`, icon 0. The report says "All text fits this label." (`ui-4400-08-t4-auto.png` vs `ui-4400-09-t4-layer-layout-no-icon.png`). Also lost: phone, website, "IF FOUND" line, the rounded outline.
- Repro C: 70×30, QR size "Large" → icon and CAMERA appear, logo moves, footer changes (`ui-4400-06-t3-qr-left-large.png`). A QR size option swaps the whole layout.
- Root cause: `TypeBadge` is rendered only at StickerRender.jsx:890 and :942 (general layout). The three-column layout (:602-687, t2x/t2l/t2m/t3), compact (:690-710), t1 (:491), tc (:518), round/square (:378) and `LayoutArtwork.jsx` never draw it. `layoutDraft.js:2` TYPES = logo, name, sku, code, caption. `smartStickerLayout.js` has no icon layer.
- Category → icon drawn (general layout, 100×45): `getEquipmentType` (tokens.ts:712-732) reduces everything to 10 types first, so the Cable/Case/Gimbal entries in TypeBadge.jsx:106-124 are unreachable from StickerRender.
  - Icon mapping is from code reading plus the presence check; each glyph on the sheet was not inspected.
  - Camera→Camera; Lens→Lens; Lighting/Light→Lighting; Audio→Audio; Battery→Battery/Power; Grip/Tripod→Grip; Other→Other (box).
  - Monitor→**Wireless** (regex `monitor|wireless video`, :719).
  - Cable, Media, Storage, Case, Gimbal, unknown, blank→**Accessories** (plug icon).
- Fix: add an icon/category layer to the three-column layout and the layer model (default on), from one shared function. Test: every template × QR/barcode/none × editable on/off asserts one `svg[viewBox="0 0 24 24"]` when `showCategoryBadge` is true. Effort M.

### DSA-02 — SKU shrinks without limit and without any warning
- P1 · readability / missing guard · f621d49 · confidence high
- Repro: Round 30 mm + `CAM-SONY-FX3-BODY-KIT-2026-A01` → SKU 0.82 mm; 45×25 + 40 chars no hyphen → 0.57 mm; 70×30 + 40 chars → 1.01 mm (`14-worst-cases.png`, `03-sku-lengths-p*.png`). App warning count for the SKU: 0.
- SKU size in mm (`*` = wrapped to two lines at a hyphen):

| tpl | 10 ch | 20 hyph | 30 hyph | 40 hyph | 20 plain | 30 plain | 40 plain |
|---|---|---|---|---|---|---|---|
| t1 32x10 | 2.05* | 2.05* | 2.05* | 1.66* | 1.69 | 1.13 | 0.83 |
| t1l 45x15 | 2.6 | 2.56 | 2.4* | 2.31* | 2.36 | 1.57 | 1.16 |
| t2 38x19 | 2.6 | 2.4* | 2.4* | 1.87* | 1.9 | 1.27 | 0.94 |
| t2x 51x25 | 2.91 | 2.4* | 1.77* | 1.34* | 1.36 | 0.91 | 0.67 |
| t2l 45x25 | 2.46 | 2.38* | 1.49* | 1.13* | 1.15 | 0.77 | 0.57 |
| tc 98x15 | 2.6 | 2.43 | 1.62 | 1.2 | 2.24 | 1.5 | 1.11 |
| t2m 62x29 | 3.6 | 2.4* | 2.27* | 1.72* | 1.75 | 1.17 | 0.86 |
| t3 70x30 | 3.6 | 2.21 | 2.4* | 2.0* | 2.04 | 1.36 | 1.01 |
| t4 100x45 | 5.27 | 2.68 | 2.4* | 2.4* | 2.47 | 1.65 | 1.22 |
| tp 32x10 | 2.4 | 2.4* | 2.19* | 1.66* | 1.69 | 1.13 | 0.83 |
| tq 51x25 | 2.8 | 2.8 | 2.4* | 2.4* | 2.66 | 1.77 | 1.31 |
| tsq 40x40 | 3.2 | 2.74 | 2.4* | 2.4* | 2.52 | 1.68 | 1.25 |
| tcr 30 dia | 1.65 | 1.22 | 0.82 | 0.6 | 1.13 | 0.75 | 0.56 |
| tov oval | 2.46 | 2.38* | 1.49* | 1.13* | 1.15 | 0.77 | 0.57 |

- Minimum per template over tested inputs is the last column. With "code on small labels" on, t2 reached 0.93 mm at 30 hyphenated.
- Root cause: `skuLine` (StickerRender.jsx:173-200) fits by width only, has no minimum, wraps at one hyphen at most, and sets `overflow: visible`, so `markShortenedText` (textFit.js:86, `overflow: hidden` lines only) cannot report it. The round label forces one line and caps at 1.65 mm (:426).
- Fix: floor at 1.8 mm, allow more hyphen breaks, and warn in preview and planner when it still does not fit. Test: SKU length 5–40 × templates asserts size ≥ floor or a warning. Effort M.

### DSA-03 — "Logo: Hidden" can print a label with no Babin Rentals branding, with no warning
- P1 · mandatory content missing · both builds · confidence high
- Repro: 62×29 → Code type Barcode → Logo position Hidden. Preview: `CAMERA | Sony FX3 Body | CAM-FX3-01 | 9712052571 · babinrentals.com`, 0 images, no "Babin Rentals" (`ui-4400-05-t2m-hidden-barcode-no-brand.png`). On 100×45 text-only the logo goes and only the "PROPERTY OF BABIN RENTALS" line remains.
- Root cause: `logo()` returns null (StickerRender.jsx:209); the property line prints only when `t.h >= 45` (:815); `jobPlanner.js:626-630` uses `logoHidden` only for barcode width. The QR "show brand" toggle off forces the same state (:118). By code this applies to any general-layout size under 45 mm; observed on 62×29 only.
- Fix: when hidden, print the brand text line; add a planner error for a label with no branding. Test: every template/code/placement asserts an `img` or /Babin Rentals/i. Effort S.

### DSA-04 — Logo position is mostly a no-op; "Top bar" never differs from "Left column"
- P2 · broken/confusing control · both builds · confidence high
- Repro: 70×30 QR → Left / Top bar / Hidden: logo box identical (`[25,88,165,108]` px). `06-logo-placement-p*.png`: across 14 templates × 3 placements × {QR, text-only}, the logo disappears in one cell (t4, hidden, text-only).
- Root cause: `compactLogo` (:330) and the three-column logo (:628) ignore `placement`; "header" is not read anywhere in StickerRender.
- Fix: implement or remove "Top bar"; make Hidden consistent, with the DSA-03 guard. Effort S–M.

### DSA-05 — Tall custom labels: category word and footer run past the frame (still occurs)
- P1 geometry on a preview-only feature (effective P2 today) · f621d49 · confidence high
- Repro: custom 45×100, short name. "CAMERA" at 6.75 mm is cut by the frame by 13.6 mm (shows "CAMI"); 60×100 by 7.0 mm; 70×100 by 2.6 mm. Footer at 6.75 mm shows "PR…", "IF …", "97…" (`14-worst-cases.png`, `09-custom-sizes-p*.png`).
- Earlier-commit items: 45/60/70×100 still occur. 40×40 built-in square no longer occurs (that layout has no category word); custom 45×45 fits. Oval name ~1 mm not reproduced (1.8–2.0 mm); the oval SKU is what falls to 0.57 mm.
- App warning: the ellipsised footer lines are reported (3 on 45×100); the cut "CAMERA" word is not.
- Root cause: sizes scale with height only (`footMm = max(2.1, h*0.072)`, `badgeMm`, :743-748); the `fitH` budget (:755-775) is vertical only.
- Fix: clamp height-derived sizes by available width. Test: custom sizes with w/h < 1 assert no text Range outside the frame. Effort M.

### DSA-06 — Layer-edited labels overlap and break the SKU mid-token on small and round sizes
- P1 · broken geometry · f621d49 · confidence high for rendering, medium for how often users reach it
- Repro: `10-editable-artwork.png` (LayoutArtwork with the default draft, the state right after ticking "Customize layer layout").
  - t1, tp: name printed over SKU and caption.
  - t1l, t2, tc, tov with a 30-char SKU: name and SKU overlap.
  - tcr: all text in one heap.
  - SKU split as `CAM-FX3-0/1`, `CAM-SONY-FX3-BO/DY-KIT-2026-A01`.
  - Circle and oval render as plain rectangles.
  - On yellow the logo keeps a white box (`ui-4400-11-t4-layers-yellow.png` was captured but not viewed; this is from code).
- Root cause: `artworkGeometry` (layoutArtwork.js:156-234) scales the 70×30 master linearly; `artworkTextFit` (:269-307) breaks inside words and returns `fits:false` at 1.8 mm, while `LayoutArtwork` draws it unclipped. LayoutArtwork.jsx:59 always uses the built-in logo. The planner does block such a label at print time (`jobPlanner.js:619-620`), but the Designer says "All text fits".
- Also: the unsupported-size message lists five sizes (DesignerLayerEditor.jsx:58) while `ARTWORK_TEMPLATES` is all 14 (layoutArtwork.js:11).
- Fix: limit the editor to sizes with an accepted mapping or give each size its own default draft; surface `fits:false` in the Designer; break SKUs only at hyphens. Effort M–L.

### DSA-07 — Every 100×45 label cuts its two fixed lines
- P2 · f621d49 · confidence high
- Repro: any item on 100×45 with QR: "PROPERTY OF BABI…", "IF FOUND, PLEASE C…" at 2.01 mm (app reports both). Also on the Rack header preset in the live UI and on the manual presets that suggest 100×45 (`13-manual-presets.png`).
- Root cause: StickerRender.jsx:815, :829 use `text(footMm)` with ellipsis instead of `fitMm`. The app's advice to "shorten the value or give this item a short name" cannot fix a fixed string.
- Fix: fit these lines to `textW`. Effort S.

### DSA-08 — Micro Tag always splits a hyphenated SKU onto two lines
- P3 · f621d49 · confidence high
- Repro: 32×10, `CAM-FX3-01` prints "CAM-" / "FX3-01" (`01-builtin-default.png`, first cell).
- Root cause: wrap rule `fit() < 2.2` (:177), but t1 calls `skuLine(width, 2.05)` (:501), so `fit()` is always below 2.2. Fix: compare against `min(2.2, maxMm)`. Effort S.

### DSA-09 — Custom logo of extreme proportions prints as a sliver
- P2 · f621d49 · confidence high for the render; Settings upload UI not tested
- Repro (`11-logo-failures.png` data): 2000×100 logo on 70×30 → 17.5 x 0.88 mm; 100×2000 → 0.62 x 12.5 mm. No warning.
- Fix: check aspect ratio on upload; warn when rendered height is under about 3 mm. Effort S.

### DSA-10 — Three custom-size validators disagree; custom sizes cannot print; wanted presets absent
- P2 · requirement gap · f621d49 · confidence high (from code)
- customTemplate.js:9-11: 45–120 x 25–100, rect/rounded/circle/oval, radius ≤ 2. customDimensions.js:29-50: 20–120 x 5–300, rect/rounded/cable, radius ≤ half the short side. SmartStickerProof.jsx:95: 10–120 x 8–100, four shapes. No inch/cm, no imperial presets.
- Fix: one validator, one preset list (the owner's 12 rectangles and 5 circles), a unit option. Effort M; L to make custom sizes printable.

### DSA-11 — Leaving the Designer silently discards the layer layout unless "Save current design" was pressed
- P2 · loss of unsaved work · both builds · confidence high
- Repro: 100×45 → Black → tick Customize layer layout, drag logo → Library → Designer. Colour and size are kept, but the checkbox is off and positions are gone; `babin_product_designs_v1` is `{"version":1,"rows":[]}`. Same after reload. With "Save current design", layout, colour and size survive a reload.
- Note: main f621d49 already has the button and device persistence (DesignerView.jsx:818); it is not PR-#92-only. The UI states numbered and smart-size designs stay session-only.
- No confirmation message was seen after Save.
- Fix: autosave on navigation or warn about an unsaved layout. Effort S.

### DSA-12 — Several layout engines with no shared geometry contract
- P2 · architecture · f621d49 · confidence high
  1. `StickerRender.jsx:39-957`: DOM/flex layout with separate branches (round/square :378, tp :436, tq :456, t1 :491, tc :518, three-column :602, compact :690, mini :836, side-logo :870, general :921).
  2. `layoutArtwork.js:156-234` + `LayoutArtwork.jsx`: absolute boxes scaled from a 70×30 master (`layoutDraft.js:35-43`), own text fit (:269), fixed 4-module QR margin.
  3. `smartStickerLayout.js:2-117` + `smartStickerPrintProof.js` + `SmartStickerProof.jsx`: a third absolute layout with its own insets.
  4. Hand-copied geometry: `customDimensions.js:56-73`, `codeGeometry.js:121-151` and `:179-187` ("keep in step with StickerRender").
- Disagreements observed: icon, phone and website in (1) but not (2); QR size auto vs large on 70×30 lands in two branches of (1) with different content.
- Disagreements from code: (2) ignores shape and custom logo; (3) is not used by the Designer preview; safe inset is 2.5 mm in `snapshotArtwork` (layoutArtwork.js:239), 2 mm in `validateLayoutDraft` (layoutDraft.js:62), 1–4 mm in template `safe`, 1/2.5/4 in `smartProofInset`.
- Fix: one `layoutLabel(template, content, options) → layers[]` used by preview, editor, planner and export. Effort L.

### DSA-13 — Manual label families are only a corner word; state leaks between sections
- P3 · both builds (driven on :4401) · confidence high
- Repro: Rack & Shelf → "Rack header" → fill fields → Other Stickers: title, code and "RACK" carry over. Choose "Branding · company logo", then Products: the product size is now 45×25 instead of 70×30. A blank manual label previews "Equipment Item | SKU-XXXX". The Fragile preset gives `FRAGILE · HANDLE WITH CARE | WARN-001 | FRAGILE` on the ordinary white layout; by code a preset sets only the corner word and size.
- 36 presets in two flat dropdowns (8 location, 28 other) with a text filter; "Other" mixes case, operations, transport, technical and branding.
- Fix: clear fields on section change, keep a separate manual size, let presets set colour/icon, group the list. Effort M.

### DSA-14 — QR placement "Left side" does nothing on the default layout; layer drags fail silently
- P3 · both builds · confidence high
- 70×30, QR placement Left: QR stays at x=485 px. It applies only in the general layout (:923).
- Dragging the logo onto the QR, or dragging the locked QR layer, snaps back with no message. No hide control for layers (Lock, Undo, Redo, Reset only).
- PR #92: the "snap guides" are dashed centre lines shown within 0.4 mm of centre; by code nothing snaps beyond the existing 0.5 mm grid. "Center X" on the logo after "Large QR" answers "Cannot center layer without overlapping."

### DSA-15 — Fixed sub-1.8 mm text on small and round labels
- P3 · f621d49 · confidence high
- Name: t1 1.45 mm, t1l/t2 1.75 mm, tcr 1.45 mm (hard-coded :500, :700, :425), below `NAME_MIN_MM`. Smallest footer text: t2x/t2l 1.57 mm, tp 1.46 mm, t1l 1.65 mm.
- Fix: raise to 1.8 where the box allows, or drop the line. Effort S.

### DSA-16 (IDEA) — Saved styles do not include the layer layout
- A style is sizes + colour + code ("70 × 30 mm; white, QR code"). Applying a style or switching size does not discard manual layer positions (t4 positions were intact after t3 and back). On PR #92 a smart preset replaces them without asking; two Undo steps restore them. Consider saving the layout in the style.

### Designer control table (G) — identical on :4400 and :4401 unless noted

| Control | Result | Note |
|---|---|---|
| Zoom in/out, Actual size, Fit preview | works | 250% → 270% → 100% (265x113 px for 70x30) → 250% |
| Auto-fit checkbox | not toggled | |
| Size cards, More sizes select | works | |
| Multiple sizes | works | 3 pieces, "3 sizes · 3 stickers" |
| Colour | works | no grey (C) |
| Code type | works | |
| Logo position | broken/confusing | DSA-03, DSA-04 |
| Text size | works | name 29.8 / 32.7 / 26.8 px |
| QR size / placement | confusing | DSA-01 repro C, DSA-14 |
| Number each copy | works | "CAM-FX3-01 → CAM-FX3-03"; disables layer editing with a clear message |
| Layer drag, undo/redo | works (both builds) | refusals silent |
| Layer resize (handle, Width field), lock, reset | works (:4401 only tested) | |
| Layer hide | not implemented | |
| PR #92 smart presets, Center X/Y | works | undoable |
| Rack & Shelf / Other Stickers | works (:4401) | DSA-07, DSA-13; no layer editor for manual labels |
| Saved styles: save, publish, use | works (:4401) | DSA-16 |
| Survive leaving / reload | only after "Save current design" | DSA-11 |

## 4. Not covered, and why
- Physical print and scan: no printer or scanner. All sizes are screen measurements.
- Print Queue, PDF/SVG/PLT export: read (they reuse `StickerRender` via `PlacedSticker.jsx` / `PrintView.jsx`) but not rendered or compared with the Designer preview. Print blocking for missing branding was checked in `jobPlanner.js` only.
- Library CustomSizeEditor, Production `SmartStickerProof` / `CustomGeometryProof`: limits from code; `smartStickerLayout` output not rendered.
- Settings custom-logo upload checks.
- Custom caption entry in the layer editor: the script did not find the input.
- Smart 7-step sizes, Rack & Shelf bulk numbering, Marketing panel, batch paste, "Apply size & style to all".
- Phone layout and dark app theme.
- Barcode layouts are rendered (`08-barcode-fontscale.png`) and in the matrix, but not analysed finding by finding.
- Issue #93 text was not fetched (no network); the reproduction follows the title in the brief.
- `ui3.cjs` (resize, lock, presets, styles, manual sections) ran on :4401 only.
