# ST-14 — Equipment, kit and location label types (read-only increment)

This draft provides a synthetic preview model and an optional read-only catalog panel on the Import page. No device writes, production integration, or database migration. The model returns five types, recommended existing templates, parent/child relationships, and candidate identifiers. Equipment tags are preserved exactly.

| Type            | Parent                        | Preview template                 |
| --------------- | ----------------------------- | -------------------------------- |
| Equipment       | Optional kit, rack, warehouse | Existing category recommendation |
| Kit/case        | Optional rack or warehouse    | t4 (100 × 45 mm)                 |
| Child accessory | Required equipment or kit     | t2x (51 × 25 mm)                 |
| Rack/shelf      | Required warehouse            | t4 (100 × 45 mm)                 |
| Warehouse       | None                          | t4 (100 × 45 mm)                 |

Input schema: babin.label-catalog.v1, up to 500 rows, 5 MB. Required id/type/name; physical assets must carry their existing asset_tag. Optional category and parent_id. All row identities and preview codes must be case-insensitively unique; invalid or orphan relationships fail closed. Only allowlisted fields are carried to the preview.

Location codes LOC:RACK:<id> and LOC:WAREHOUSE:<id> are proposed namespaces, not approved production codes. Before enabling them, review actual Rental OS identifiers and collisions with existing inventory/order codes, approve the namespace, and verify scanners. Existing bare-SKU equipment QR policy is unchanged. No order label implementation.

The panel filters by type, shows the selected label size, identifier and relationships, and uses a non-scannable schematic explicitly marked preview only. It does not write to the library or queue. The combined candidate reconciles ST-13 ImportView changes and adds a browser check that the catalog cannot alter the existing OS queue. Next: render approved relationship labels with the existing renderer, test layout and barcode/QR behavior, review authorization and data minimization, and verify physical print/scan. The fixture tests do not establish actual rendering or hardware acceptance. Do not mark ST-14 complete or merge automatically.

Follow-up: the catalog uses the existing StickerRender component for read-only physical asset artwork. Proposed location artwork has codeType=none; there are no catalog print or queue actions. Location namespace remains unapproved, and relationship-specific contents layout and printing still require validation.
