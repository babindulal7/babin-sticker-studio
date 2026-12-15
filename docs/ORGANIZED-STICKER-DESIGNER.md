# Organized sticker designer

Owner request: separate product labels from rack/shelf labels and other stickers. Reuse the existing manual-label storage, collision validation, numbering, print queue and history. No changes to inventory or production data.

## First implementation

- Products: existing inventory designer.
- Rack & Shelf: rack headers, shelves, bins/drawers, storage zones and equipment positions.
- Other Stickers: cases, kits, ready, return inspection, repair/quarantine, charging, handling warnings, property and return-to labels.
- The type selector fills the corner badge and suggests an existing approved size. Example text and code are guidance only, not actual registered asset/location IDs. Existing saved manual labels remain accessible.
- Workflow stickers are physical indicators only. They cannot change availability, rental status or safety checks in Rental OS.
- Codes still use the existing manual label validation and must not collide with equipment or numbered unit identities.

## Remaining work

- Dedicated large-format rack headers and shelf strips; measure actual racks before approving any new print geometry.
- Individually editable text, logo, code and optional additional fields, consistent with the approved left-middle logo policy; use current renderer until the all-size visual editor is complete.
- Saved label type metadata, grouping/search and bulk hierarchical location generation (warehouse/rack/shelf/bin). Preserve old saved designs and code identity on migration.
- QR payload and internal location resolution review: no false public product links, no unregistered location tokens, no automatic Rental OS mutation. A separate marketing QR workflow can be considered later.
- Color conventions and physical verification. Do not rely on color alone to indicate status.
- Unit/browser/print acceptance, including preview vs queue/PDF/native output and all sizes. Custom print geometry remains gated.
