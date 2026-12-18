# Sticker Studio UI improvement scope

Design source: existing Skin tokens and components; keep light-gray workspace as default. Owner preference: Designer controls left, artwork right on desktop/tablet; preview above controls on phone. This change applies only to Designer, not shared Print workspace.

## Current candidate

- Consistent source switcher for Products, Rack & Shelf, and Other Stickers, selected state and wrapped labels.
- Left inspector and right preview at 768 px and above; preserve mobile preview above controls and fixed print actions.
- Preserve existing keyboard/focus behavior, current data, printing geometry and existing responsive tests.

## Parallel integration

PR #80 owns the global sidebar collapse, adjustable Library widths/density, size chip wrapping and layout persistence. Reconcile its UI-only delta with #81 before release, retaining #77 updater gates independently. Do not blindly merge overlapping CSS/tests.

## Next UI work

1. Library: fast searchable equipment, adjustable row heights and column widths; SKU column narrower, size selector larger and multi-size chips fully visible; quantity and serial editing in place. Sticky bulk controls and warning-only duplicate printing.
2. Designer: smart automatic/assisted/manual modes; organized content, size, layers and appearance sections; canvas zoom, fit, actual size and guides; select/resize/move text, SKU, logo and QR; versioned per-size templates and undo/redo. Keep mandatory logo and actual identity.
3. Rack & Shelf: searchable saved rack/shelf/bin designs, location hierarchy and bulk numbering; no location creation from sample labels.
4. Other Stickers: categories for operations, transport, technical and branding; use real validated destinations for public marketing links and keep internal labels separate.
5. Print Queue: sticky Print action, multi-size grouped queue, counts, paper and waste estimate, clear warnings and print history.
6. Settings: organize Branding, Printing, Templates, Backup and Updates. Shared UI tokens, accessible states, light/dark modes.
7. Acceptance: compare with Skin design reference, inspect every screen at 320, 390, 768, 1024, 1440, 1920 px, native Mac and Windows; verify no clipped text or controls, keyboard operation and actual preview/print parity. Fix current #81 failing unit/QR/format and browser gates before release.

No production changes, merges, installation, spending or reduction of security/print gates.

## Revised owner layout: selected products left, Designer right

This supersedes the earlier left-side inspector preference. Desktop has a dedicated searchable selected-product rail, artwork canvas and inspector to its right. Tablet keeps the selected rail left with the canvas/controls stacked on the right; phone uses a compact horizontally scrolling selection strip. Library gains a distinct append-to-Designer selection action, plus Create sticker shortcuts for Rack & Shelf and Other Stickers. Opening a batch replaces it; adding selected appends without duplicate identities. Selected records resolve from the current inventory; no label queues or equipment records are mutated by the new actions. Layout and browser acceptance remain required.

## Batch design phase 1

Session product drafts preserve sizes, copy quantities and appearance by equipment key; explicit save, switching products and Add from Library keep draft edits. Apply size & style shares appearance and sizes, not identities or quantities; strips custom URL and does not propagate numbered or smart-size plans. Check and add all (2026-12-17, it replaced Queue all selected designs) shows every selected product's sticker first, then queues the accepted ones in one local transaction through the existing Library batch validation. A product without a saved design takes its category's look, else the look of the batch. Every item must have a current inventory identity. Numbered, OS-authoritative and reviewed smart-size jobs remain on their existing dedicated paths. This is session state, not durable saved-template storage; full layer editing and print acceptance are pending. Tests added; no release authorization.

## Persistent designs and expanded manual presets

Ordinary product designs save sizes, copy quantity and allowed appearance options through the existing Electron/browser storage API, keyed to the equipment identity and exact SKU. Custom product URLs remain in the Library; reusable saved styles never carry custom destinations. Numbered and reviewed smart-size jobs are intentionally not restored as ready-to-print jobs. An unreadable optional design store is preserved and warned about; it does not prevent the app opening. The new local key is not yet included in portable JSON backup/restore; that remains a follow-up. Eight location and 27 other presets use existing printable dimensions. Larger rack/shelf formats, actual marketing QR destinations and full freeform print rendering remain separate acceptance tasks.

## Portable product designs

The JSON backup and safety snapshot include validated product designs. Restore updates design state together with inventory. An older backup without a design section retains matching local designs; merge retains existing designs on duplicate keys; replace uses the supplied design section. Exact equipment identity and SKU must match. Unreadable local design storage is not overwritten. End-to-end restore acceptance is pending.

## Regression repair batch

Keep ordinary single-record navigation on the full Library order rather than growing a batch as the user browses. Preserve explicit multi-product selection. At tablet widths retain three columns; at phone widths collapse the selection rail behind an accessible toggle to reserve preview and print-action space. Restore the typed manual badge in the standard renderer. Renumbering tests now assert the owner-approved warning-only policy for identity collisions, retaining history protection. The widest synthetic micro label is allowed to report actual clipping, never falsely claim a fit. The all-size audit records rendered text and accounts for local font ascent/descent without relaxing outer artwork boundaries or QR assertions. Fresh browser verification is required; formatting remains outstanding.
