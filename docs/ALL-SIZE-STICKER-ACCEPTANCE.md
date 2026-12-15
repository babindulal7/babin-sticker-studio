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
