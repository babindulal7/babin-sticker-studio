# Rental OS adapter contract (ST-13, read-only)

Status: the file contract, preview and queueing are built (PR #7, `src/utils/osUnitImport.js`). PR #10 integrates the file module with the shared print planner, synthetic fixtures and tests for fixture import, duplicate conflicts, offline retry and permissions. There is no live integration. Nothing here calls the network, writes to Rental OS, or changes a schema. Any live sync needs the owner's approval first.

## File contract: `babin.unit-labels.v1`

- Top level: `schema` (exact text) and `units` (array). Other top-level fields are ignored and never imported.
- Limits: at most 500 units and 5 MB per file. Split larger exports.
- Required unit fields: `unit_id`, `product_id`, `asset_code`, `asset_tag`, `name`, `category`, `status`.
- Optional unit fields: `serial_no`, `short_name`.
- Text fields must be exact: no leading or trailing spaces, at most 512 characters, no control characters. Asset tags are limited to 118 characters so the existing 120-character history key (tag plus #1) fits; tags are never truncated. A unit tag cannot match any product code in the export or accumulated OS queue, including retired rows in the export.
- A unit is retired, and skipped and counted, when `status` is `Retired` (any letter case) or `retired_at` or `retiredAtAd` is set.

Synthetic example (from `tests/fixtures/rental-os/unit-labels.v1.json`):

```json
{
  "schema": "babin.unit-labels.v1",
  "units": [
    {
      "unit_id": "u-0001",
      "product_id": "p-001",
      "asset_code": "EQ000001",
      "asset_tag": "EQ000001-01",
      "name": "Synthetic camera body A",
      "category": "Camera",
      "status": "In Stock",
      "serial_no": "SYN-0001",
      "short_name": "CAM A"
    }
  ]
}
```

## Identifiers

| Field        | Role                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `asset_tag`  | The canonical physical asset identifier. It is the bare value on the sticker and the unit SKU. Unique in the file, in any letter case. |
| `unit_id`    | The Rental OS record key for the physical unit. It identifies a re-import of the same unit. Unique in the file.                        |
| `product_id` | The Rental OS product the unit belongs to.                                                                                             |
| `asset_code` | The product code (for example `EQ000001`). It is never printed as a unit label, and it must differ from `asset_tag`.                   |

Product mapping: one product code (`asset_code`) maps to one or more unit tags (`asset_tag`). The mapping is taken from the file. It is never inferred from names or categories.

## Import rules

- Preview (`previewOsFile`) validates the whole file before anything is queued. One bad row refuses the file.
- Queueing (`appendOsLabels`) builds a copy of the queue. If any label fails, nothing is added and the queue is unchanged.
- A unit already in the queue with the same identity counts as already queued. It is not added again.
- The PR #7 handoff rules that OS labels are not added to the editable library. That is not yet tested in this branch.
- Queue entries of OS labels must have quantity 1 and no sequence. `validateOsQueue` refuses any queued label that was changed afterwards, before printing.

## Conflict rules (fail closed)

| Situation                                                | Result                            |
| -------------------------------------------------------- | --------------------------------- |
| Two units share an asset tag, in any letter case         | Preview refused                   |
| Two rows share a `unit_id`                               | Preview refused                   |
| `asset_tag` equals `asset_code`                          | Preview refused                   |
| The queue holds the unit under another tag or product    | Queueing refused, queue unchanged |
| The queue holds the same unit with the same identity     | Counted as already queued         |
| A queued OS label is changed (quantity, sequence or tag) | Refused before printing           |
| A legacy sequence expands to a tag the file also holds   | Refused                           |

## Offline and retry

- Import works with no network. The file is the transport.
- A failed import leaves the queue unchanged. Retrying the same file adds each label once.
- A future sync would retry with the same `unit_id` keys. Repeating a pull changes nothing.

## Permissions and secrets

- The import path makes no network call (tested by replacing `fetch` with a function that fails).
- Fields that look like credentials, such as `token`, `password` or `api_key`, are ignored and never copied onto a label (tested).
- The desktop app holds no service key, token or password.
- A file is not proof of ownership or current status. Staff reconcile each identity against Rental OS before physical use.
- Requirement for any future sync: a server-issued, read-only credential scoped to physical-unit export. It is rotated and never stored in the desktop app.

## Not built, and needs owner approval

- Rental OS exporter that emits `babin.unit-labels.v1` from authorised records. It belongs in the Rental OS codebase.
- Server-side role checks and revalidation of each identity at import time.
- Any live sync, production network call, or schema change.

## Merge order

PR #10 reconciles PR #7 and PR #9 with the merged ST-01–ST-12 planner. Review and verify the combined draft before merge; do not merge the older branches separately.
