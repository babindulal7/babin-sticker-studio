import { describe, expect, it } from "vitest";
import { STORE_KEYS } from "../src/config/tokens.js";
import {
  applyProfileBackup,
  collectProfileBackup,
  pickProfileBackup,
  profileBackupErrors,
} from "../src/utils/profileBackup.js";

const label = (code) => ({ title: code, code, badge: "RACK", templateId: "t3", savedAt: null });
const payload = (...codes) => ({ version: 1, labels: codes.map(label) });

describe("manual-label backup integration", () => {
  it("collects labels into export and safety snapshot", async () => {
    const saved = payload("RACK-01");
    const backup = await collectProfileBackup(async (key) => (key === STORE_KEYS.manualLabels ? saved : null));
    expect(pickProfileBackup(backup).manualLabels).toEqual(saved);
  });

  it("merges labels without replacing a local code and reports failed writes", async () => {
    const local = payload("RACK-01");
    let stored;
    const loadChecked = async () => ({ ok: true, value: local });
    const save = async (key, value) => {
      stored = value;
      return { ok: true };
    };
    const result = await applyProfileBackup({ manualLabels: payload("RACK-01", "RACK-02") }, "merge", {
      loadChecked,
      save,
    });
    expect(result.written).toContain("manual labels");
    expect(stored.labels.map((entry) => entry.code)).toEqual(["RACK-01", "RACK-02"]);
    const failed = await applyProfileBackup({ manualLabels: payload("RACK-02") }, "replace", {
      loadChecked,
      save: async () => ({ ok: false }),
    });
    expect(failed.skipped).toContain("manual labels");
  });

  it("rejects unsupported versions and duplicates", () => {
    expect(profileBackupErrors({ manualLabels: { version: 99, labels: [] } })).not.toEqual([]);
    expect(profileBackupErrors({ manualLabels: payload("RACK-01", "RACK-01") })).not.toEqual([]);
  });
});
