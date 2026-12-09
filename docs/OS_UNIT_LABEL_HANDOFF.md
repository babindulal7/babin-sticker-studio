# Rental OS physical-unit label handoff (candidate)

Use the read-only JSON import for individual physical assets. Existing CSV/Excel product inventory imports remain supported, but a product stock count is not evidence of physical-unit identity.

Schema: `babin.unit-labels.v1`, with `units` containing unit_id, product_id, asset_code, asset_tag, name, category, status, optional serial_no and short_name. Maximum 500 units per file and 5 MB. Retired units are skipped. No network request, credentials, or live data writes. Staff must reconcile tags with the authorized OS export before applying labels.

The imported tag is the bare SKU encoded on the label. The preview requires operator confirmation and queues one copy per unit. Reimport is idempotent; conflicting queue identities fail closed. The shared planJob preflight checks OS identity across the complete queue, including generated legacy sequences in other batches. The existing geometry, stock, print, cut and bundle checks remain in force. Use the existing job history for a deliberate reprint of an imported unit.

The file is not authenticated proof of asset ownership. A legacy product-only import does not establish unit identity. This candidate does not add live sync or change OS permissions, and cannot replace physical scan or print acceptance. Independent review and CI are required before merging. The ST-13 contract and synthetic fixtures from PR #9 are included in this combined candidate.

Asset tags must fit the existing history key (118 characters maximum). A physical tag matching any product code in the same export or accumulated OS queue is rejected, not renamed.


## Shared template preferences (candidate)
Studio is the geometry source of truth. The versioned catalog at src/config/sharedStickerTemplates.v1.json records all 11 existing templates; the five explicitly selectable physical-unit handoff templates are t2x (51×25), t2l (45×25), t2m (62×29), t3 (70×30), t4 (100×45), in mm. Smaller, cable flag, hidden and prep tags remain available through Studio's existing design workflow, not explicit OS preferences. OS unit files may include optional top-level template_hint {catalog:'babin.sticker-template-catalog.v1',id,width_mm,height_mm}; no hint preserves current automatic selection. Consumer checks exact version, ID, dimensions and actual local renderer geometry; never accepts supplied arbitrary geometry. Reimport of a unit already queued with a different preferred template is refused, not overwritten. The preference is not a new print event or physical verification; existing preflight and design remain authoritative. No change to bare asset tags, code settings, existing quick-print sizes, renderer, or database. Keep both repos' catalog files identical and bump schema for incompatible geometry changes. CI and full cross-app/physical acceptance pending.
