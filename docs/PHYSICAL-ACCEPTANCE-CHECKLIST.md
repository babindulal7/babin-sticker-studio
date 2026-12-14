# Physical Acceptance Checklist — Sticker Studio

**Status:** Pending owner physical verification (synthetic test assets only).  
**Rule:** Do **not** switch Sticker Studio's public QR resolver status to `verified` or print production dual-purpose QR labels until all items below pass on physical hardware and staging/production `/e/<token>` is approved.

---

## Pre-Test Setup (Synthetic Only)

1. Open Sticker Studio using the verified test candidate build (`Settings` -> `Dual-purpose QR link`).
2. Keep `Public resolver status` on **Unverified** or **Staging / Test route** during the test.
3. Add or select 3 synthetic test items in the **Library**:
   - **Standard equipment**: e.g. `Sony FX3 (Test)` / SKU `TEST-FX3-01`
   - **Shared-SKU multi-unit**: e.g. `V-Mount Battery (Test)` / SKU `TEST-BAT-98` (quantity `2`, numbered or unit-tokenized)
   - **Rack / Shelf / Case**: e.g. `Camera Rack A2 (Test)` / SKU `TEST-RACK-A2` (`Label identity type`: `Rack`)

---

## Checklist

| #   | Check                                                | How to Verify                                                                                                                                                                                     | Pass? |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 1   | **Epson printer output**                             | Print a test A4 sheet and/or thermal roll strip at **100% scale** (no "Fit to page"). Verify ink density, crisp edges, and no smudging or clipped borders.                                        | [ ]   |
| 2   | **Actual-size sticker measurements**                 | Measure printed labels with a ruler/calipers against template dimensions (e.g. `70 x 30 mm`, `51 x 25 mm`, `32 x 10 mm`, `30 mm` round). Confirm quiet zone (>= 4 modules on >= 25 mm labels).    | [ ]   |
| 3   | **QR scanning using a phone camera**                 | Point an iPhone (iOS Camera) and an Android phone at the smallest supported QR (`32 x 10 mm` or `45 x 15 mm`) and a standard `70 x 30 mm` QR. Confirm immediate recognition as an HTTPS web link. | [ ]   |
| 4   | **Equipment booking website destination**            | Tap the link on the phone. Confirm it opens the Babin Rentals `/e/<token>` page showing the equipment name and current SKU, with **zero** internal IDs, serials, costs, or client/booking data.   | [ ]   |
| 5   | **Exact inventory unit identification in Rental OS** | Scan the same QR inside Babin Rentals OS (camera or USB/Bluetooth wedge). Confirm it resolves the exact `equipment_unit` and displays **both** the SKU and the equipment URL.                     | [ ]   |
| 6   | **Legacy SKU compatibility**                         | Scan an existing bare-SKU QR code and a Code 128 barcode in Sticker Studio (`Library -> Scan QR`) and Rental OS. Confirm both resolve cleanly.                                                    | [ ]   |
| 7   | **Duplicate printing warning**                       | Queue the same SKU on the same sticker size twice without marking as deliberate copies. Confirm Sticker Studio shows a **warning** and still allows printing (does not disable Print).            | [ ]   |
| 8   | **Printed text readability**                         | Visually inspect equipment name, bold SKU, `S/N` (on >= 29 mm labels), phone number, and website text at arm's length under normal warehouse lighting.                                            | [ ]   |

---

## Sign-Off (Owner Only)

- **Tested by:** _______________________
- **Date:** _______________________
- **Printer / Media used:** _______________________
- **Devices tested (iOS / Android / Scanner):** _______________________
- **Approved for production Dual-Purpose QR links?** `[ ] Yes` / `[ ] No`
