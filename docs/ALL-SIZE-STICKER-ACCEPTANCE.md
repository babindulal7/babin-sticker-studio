# All-size sticker identity acceptance (owner report, 2026-12-15)

Scope: every built-in template, including the hidden property and prep check exceptions. Browser acceptance must inspect actual artwork; markup containing a name is not evidence it prints visibly.

## Source review

- Micro 32×10: name intentionally omitted when SKU wraps; with QR, available width shrinks further.
- Mini 45×15: fixed logo consumes 13 mm before text/QR sizing.
- Compact 38×19: vertical budget is not covered by the previous 25 mm+ fix.
- 45×25, 51×25, 62×29, 70×30: shared column renderer; check real SKU and short-name visibility.
- 100×45: contents/serial/footer can compete with identity.
- Cable 98×15: name omitted with wrapped SKU plus length; two-sided panel constraints.
- Round 30: current renderer has SKU but no equipment name. Fixed code size consumes 56% diameter.
- Square 40: shared column renderer with narrow text width.
- Oval 51×25: fixed left QR and narrow text region; check curved boundary.
- Hidden 32×10 and prep 51×25: intentionally text-only; preserve SKU, ownership or writable prep fields.
- Custom shapes: validate actual selected geometry separately, including narrow, square, round, oval, and min/max limits.

## Browser audit added

The new acceptance spec exercises each of the 14 presets in both default and enabled-small-QR configurations, using a representative long equipment name, short name and SKU. It records screenshots, actual QR width/label-width ratio, module size, identity clipping and overlap. Soft assertions report defects independently. It is expected to expose unresolved defects, not bypass them. QR mode is explicitly SKU-only to isolate layout from resolver integration.

## Release gates

- For ordinary equipment labels, show the complete SKU and a complete approved short or full name at readable size. For very small labels, remove nonessential branding/footer before sacrificing identity; if impossible, warn and recommend a larger label. Keep purpose-built text-only exceptions.
- Optimize QR space based on actual encoded payload, minimum module size and quiet zones; never shrink merely to hit a decorative percentage. Keep renderer, preview and printability calculations aligned. Test both SKU and approved URL payloads, all QR error correction levels, and actual sheet/thermal output.
- Cover cable length, serialized gear, case contents, manual labels, all colors and custom geometries in follow-up browser/print acceptance. Verify print queue/PDF matches preview and scan actual printed test sheet.
- Preserve QR tokens, SKUs, stock, serials, label dimensions, safety margins and print history. No merges, deployments or live inventory changes without owner approval.

Source review and test authoring only; exact-head CI and physical scan evidence pending.

## Expanded scope: additional sizes and sticker types

The 14 preset IDs are not the complete sticker universe. The browser matrix now derives its preset list from TEMPLATE_IDS and SIZE_GROUPS, so future catalog entries are picked up automatically.

Historical read-only proof sizes: 35 × 18 mm and 60 × 22 mm (legacyGeometryReference.js). Keep original dimensions and do not alias these to changed current presets. Existing legacyGeometryProof.spec.js must pass.

Library custom size options (customTemplate.js, CustomSizeEditor.jsx): rectangle, square (equal-sided rect), rounded rectangle, circle, oval. Current limits: width 45–120 mm, height 25–100 mm, 0.1 mm increments; circles/squares 45–100 mm; rounded corner radius >0 to 2 mm. Custom sizes remain preview-only. The separate Production Dimensions proof supports rectangle/rounded rectangle and validates cable geometry without rendering a cable proof. Do not turn either proof into production printing without explicit acceptance.

Additional label roles to check: equipment product/unit, rack, shelf, case, location, kit, accessory, hidden property, and prep check. These are roles, not necessarily unique dimensions. Include saved manual labels, per-item custom sizes, numbered copies, multi-size batches, and actual saved designs on the owner's Windows and Mac installations. The remote repository cannot enumerate local saved sizes.

Required follow-up matrix: custom boundary rectangles 45×25 and 120×100, narrow/tall 45×100 and 120×25, square/circle 45 and 100 mm, oval 45×25 and 120×100, rounded corners 0.1 and 2 mm, fractional geometry 55.5×26. Each requires identity visibility and QR geometry measurement; existing synthetic proof tests must remain read-only. Include any locally saved sizes via a read-only inventory/backup inspection. No claim of execution or physical acceptance yet.

## Owner requirement: editable visual Designer and mandatory logo

Phase 1 adds selectable sample text, size and alignment to the existing 70×30 draft editor with drag/keyboard positioning, undo/redo and versioned persistence. These drafts are not printable. The actual SKU, QR token and inventory remain unchanged.

Phase 2 release requirements: integrate selectable logo, bound equipment name/SKU/serial, optional custom text, phone/website and validated QR/barcode as real Designer layers. Support drag, resize handles, font size/weight/alignment, undo/redo, per-size saved layouts, safe boundary checks, reset and preview/queue/PDF/native-print parity. Text-only mode must support selecting and positioning SKU as a text object without altering the encoded identity. Actual SKU changes go through authorized inventory editing and reconciliation; custom text must never impersonate a different asset ID.

Every sticker must include the Babin Rentals logo, including the formerly logo-free micro, round, oval, hidden/property and other special-purpose formats. Preserve all label dimensions, prep writable fields, cutter geometry, QR quiet zones and physical readability. Use a compact approved logo variant where necessary; if a size cannot fit readable identity and logo together, surface a clear geometry warning and recommend a larger label. Do not silently suppress the logo or shrink the QR below safe module size. Verify logo bounds, contrast, no clipping and actual output for all configured preset sizes, legacy proof geometries and custom saved designs. Do not bypass the custom printing release gate.

This phase is not a claim that the printable Designer supports movable layers yet. Exact-head browser and print acceptance must pass before release.

## Owner-approved default geometry (first implementation)

The approved layout is left-middle logo, center name and complete SKU, right-middle QR; 25–50–25 is a starting point rather than an unsafe hard ratio. The first candidate applies to t2x, t2l, t2m and t3 with auto QR sizing or text only. The actual payload determines a shared scan geometry used by the renderer and QR printability panel. If the code cannot fit at the target module size, use available maximum and keep warnings; do not claim physical acceptance. Special, square, round, micro, cable, barcode and manually sized QR paths remain unchanged pending their own layout and safety acceptance. Full move/resize controls and production persistence are still pending.

## Compact and curved candidate

Micro, hidden property, square, circle and oval now have a compact real logo; square and circle use name and SKU below their code zone, oval uses a horizontal arrangement. No QR square size reduction was made for the curved paths. Verify actual ellipse containment, text wrapping and minimum readable sizes at native printer scale (especially micro/round). These are candidate layouts, not physical approval. The existing QR quiet-zone tests remain authoritative. Manual labels now always encode their own code even when the preceding product used a custom URL. Product-specific custom URL settings are reset when choosing a new, unsaved product. Remaining special templates and selectable layer geometry still require implementation and acceptance.

## Remaining five preset layout candidates

Mini and Compact now prioritize the logo, full/short name and SKU, retaining the legacy QR geometry. Prep keeps signature/date lines and moves the logo left. Cable preserves its fold and QR/barcode panel while reserving the other panel for name, identity and cable length. Flight Case moves the logo into a left-side slot for QR layouts, retaining the contents and contact information. Legacy barcode and explicit visibility settings still need acceptance. Curved QR containment checks now use the updated coordinates; round SKU uses a single fitted line to conserve vertical space. All fourteen default templates have received layout changes, not physical print approval. Custom sizes, historical proof dimensions and special barcode variations require separate acceptance.

## Print-output parity and editable draft dimensions

Pass the selected queue entry's QR configuration to the thumbnail, continuous roll preview and actual roll artwork. The sheet renderer and direct-print path already passed this setting. Planner estimates now use the configured payload, correction level and size preset where present; code-disabled labels are skipped and empty configured payloads are warnings. Physical density parity for explicit compact/large modes and all special geometries still requires tests. The existing 70 × 30 mm layout prototype gains width and height editing with half-mm snapping, undo, overlap/safe-boundary and locked QR-zone checks. This editor remains a draft tool, not an approved production layout renderer. Do not activate freeform layout output until every print path and preflight understands the same validated geometry and identity. No additional print blocker is added by this change.
