import { describe, it, expect } from "vitest";
import {
  readPlacementStore,
  putPlacementRecord,
  mergePlacementStores,
  cleanPlacementRecord,
  MAX_PHOTO_CHARS,
} from "../src/utils/placementRecords.js";
import { collectPlacementBackup, applyProfileBackup, profileBackupErrors } from "../src/utils/profileBackup.js";
import { STORE_KEYS } from "../src/config/tokens.js";
const record = (patch = {}) => ({
  itemId: "item-1",
  sku: "CAM-01",
  surface: "flat",
  widthMm: 55,
  heightMm: 26,
  avoid: [],
  choice: "candidate",
  note: "Clear panel",
  photo: null,
  marker: null,
  updatedAt: "2026-12-09T10:00:00Z",
  ...patch,
});
const store = (r = record()) => ({ version: 1, records: [r] });
describe("placement guide persistence", () => {
  it("round trips photo marker and allowlisted guidance", () => {
    const row = record({
      photo: "data:image/jpeg;base64,/9j/AAAA",
      marker: { x: 25, y: 60 },
      privateData: "ignored",
    });
    const result = putPlacementRecord(null, row);
    expect(readPlacementStore(JSON.parse(JSON.stringify(result))).records[0]).toEqual(cleanPlacementRecord(row));
    expect(result.records[0]).not.toHaveProperty("privateData");
  });
  it("refuses protected candidate but allows described alternative", () => {
    expect(() => cleanPlacementRecord(record({ avoid: ["vent"] }))).toThrow();
    expect(
      cleanPlacementRecord(record({ avoid: ["vent"], choice: "alternative", note: "Use case instead" })).choice
    ).toBe("alternative");
  });
  it("rejects non-JPEG, oversized photos and invalid marker", () => {
    expect(() => cleanPlacementRecord(record({ photo: "data:image/svg+xml;base64,AAAA" }))).toThrow();
    expect(() =>
      cleanPlacementRecord(record({ photo: "data:image/jpeg;base64,/9j/" + "A".repeat(MAX_PHOTO_CHARS) }))
    ).toThrow();
    expect(() => cleanPlacementRecord(record({ marker: { x: 25, y: 25 } }))).toThrow();
  });
  it("refuses stale edits", () => {
    const saved = store();
    expect(() => putPlacementRecord(saved, record({ note: "new" }))).toThrow();
    expect(putPlacementRecord(saved, record({ note: "new" }), saved.records[0]).records[0].note).toBe("new");
  });
  it("restore adds missing guides and keeps local", () => {
    const merged = mergePlacementStores(store(), {
      version: 1,
      records: [record({ note: "incoming" }), record({ itemId: "item-2", sku: "CAM-02" })],
    });
    expect(merged.records.map((r) => r.note)).toEqual(["Clear panel", "Clear panel"]);
  });
  it("rejects invalid backup version and duplicate identity", () => {
    expect(profileBackupErrors({ placementGuides: { version: 2, records: [] } })).not.toEqual([]);
    expect(() => readPlacementStore({ version: 1, records: [record(), record()] })).toThrow();
  });
  it("collects guides, and unreadable local store blocks restore", async () => {
    const saved = store();
    expect(
      await collectPlacementBackup(async (key) => ({
        ok: true,
        value: key === STORE_KEYS.placementGuides ? saved : null,
      }))
    ).toEqual({ placementGuides: saved });
    let writes = 0;
    const out = await applyProfileBackup({ placementGuides: saved }, "replace", {
      loadChecked: async () => ({ ok: false, error: "offline" }),
      save: async () => {
        writes++;
        return { ok: true };
      },
    });
    expect(out.skipped).toContain("placement guides");
    expect(writes).toBe(0);
  });
  it("restores checked missing guides", async () => {
    let saved;
    const result = await applyProfileBackup({ placementGuides: store() }, "merge", {
      loadChecked: async () => ({ ok: true, value: null }),
      save: async (key, data) => {
        saved = { key, data };
        return { ok: true };
      },
    });
    expect(result.written).toContain("placement guides");
    expect(saved).toEqual({ key: STORE_KEYS.placementGuides, data: store() });
  });
});
