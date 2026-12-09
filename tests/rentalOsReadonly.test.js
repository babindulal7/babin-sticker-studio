// ST-13, read-only: a Rental OS unit-label file is previewed and queued with no network call, no credentials and no live
// data. The module under test is the file module from PR #7 (src/utils/osUnitImport.js). The contract is in
// docs/RENTAL-OS-ADAPTER-CONTRACT.md. All data here is synthetic.
import { describe, it, expect } from "vitest";
import { previewOsFile, appendOsLabels, validateOsQueue } from "../src/utils/osUnitImport.js";
import fixture from "./fixtures/rental-os/unit-labels.v1.json";

const TEMPLATE = () => "t3";
const textOf = (value) => JSON.stringify(value);
const sizeOf = (text) => new TextEncoder().encode(text).length;
const previewValue = (value) => {
  const text = textOf(value);
  return previewOsFile(text, sizeOf(text));
};
const unit = (n, patch = {}) => ({
  unit_id: "u-" + n,
  product_id: "p-001",
  asset_code: "EQ000001",
  asset_tag: "EQ000001-" + n,
  name: "Synthetic camera body",
  category: "Camera",
  status: "In Stock",
  ...patch,
});
const file = (units, extra = {}) => ({ schema: "babin.unit-labels.v1", ...extra, units });

describe("Rental OS unit labels: fixture import", () => {
  it("the synthetic fixture previews to its active units, and the retired unit is skipped", () => {
    const { labels, skipped } = previewValue(fixture);
    expect(skipped).toBe(1);
    expect(labels.map((l) => l.sku)).toEqual(["EQ000001-01", "EQ000001-09", "EQ000002-01"]);
  });

  it("each label keeps the physical unit and the product code apart", () => {
    const first = previewValue(fixture).labels[0];
    expect(first.osUnitId).toBe("u-0001");
    expect(first.osProductId).toBe("p-001");
    expect(first.productCode).toBe("EQ000001");
    expect(first.sku).toBe("EQ000001-01");
    expect(first.quantity).toBe(1);
  });

  it("an optional serial number and short name come through when the file has them", () => {
    const { labels } = previewValue(fixture);
    expect(labels[0].serial_number).toBe("SYN-0001");
    expect(labels[0].shortName).toBe("CAM A");
    expect(labels[1].serial_number).toBe("");
  });
});

describe("Rental OS unit labels: duplicate conflicts fail closed", () => {
  it("two units with one asset tag, in any letter case, are refused", () => {
    expect(() =>
      previewValue(file([unit("01"), unit("01", { unit_id: "u-02", asset_tag: "eq000001-01" })]))
    ).toThrow();
  });

  it("two rows with one unit ID are refused", () => {
    expect(() => previewValue(file([unit("01"), unit("02", { unit_id: "u-01" })]))).toThrow();
  });

  it("a unit tag equal to its product code is refused", () => {
    expect(() => previewValue(file([unit("01", { asset_tag: "EQ000001" })]))).toThrow();
  });

  it("a unit already queued under another tag is a conflict, and the queue is left as it was", () => {
    const queue = appendOsLabels([], previewValue(file([unit("01")])).labels, TEMPLATE).queue;
    const changed = previewValue(file([unit("01", { asset_tag: "EQ000001-77" })])).labels;
    expect(() => appendOsLabels(queue, changed, TEMPLATE)).toThrow();
    expect(queue).toHaveLength(1);
    expect(queue[0].item.sku).toBe("EQ000001-01");
  });
});

describe("Rental OS unit labels: offline import and retry", () => {
  it("a file that cannot be read, or has no size, imports nothing", () => {
    expect(() => previewOsFile("not json", 8)).toThrow();
    expect(() => previewOsFile(textOf(fixture), 0)).toThrow();
  });

  it("an import that fails part way leaves the queue as it was", () => {
    const labels = previewValue(file([unit("01"), unit("02", { category: "Lens", name: "Synthetic lens" })])).labels;
    const suggest = (category) => (category === "Lens" ? null : "t3");
    const queue = [];
    expect(() => appendOsLabels(queue, labels, suggest)).toThrow();
    expect(queue).toHaveLength(0);
  });

  it("retrying the same import after the fault adds each label once", () => {
    const labels = previewValue(file([unit("01"), unit("02", { category: "Lens", name: "Synthetic lens" })])).labels;
    let lensTemplateReady = false;
    const suggest = (category) => (category === "Lens" && !lensTemplateReady ? null : "t3");
    const queue = [];
    expect(() => appendOsLabels(queue, labels, suggest)).toThrow();
    lensTemplateReady = true;
    const result = appendOsLabels(queue, labels, suggest);
    expect(result.added).toBe(2);
    expect(result.queue).toHaveLength(2);
    expect(result.queue.map((e) => e.item.sku)).toEqual(["EQ000001-01", "EQ000001-02"]);
  });

  it("importing the same file again after a full import adds nothing", () => {
    const labels = previewValue(fixture).labels;
    const first = appendOsLabels([], labels, TEMPLATE);
    const again = appendOsLabels(first.queue, labels, TEMPLATE);
    expect(again.added).toBe(0);
    expect(again.alreadyQueued).toBe(labels.length);
    expect(again.queue).toEqual(first.queue);
  });
});

describe("Rental OS unit labels: no credentials, no network, no live data", () => {
  it("a file carrying credentials does not put them on any label", () => {
    const secret = "synthetic-secret-value";
    const value = file([unit("01", { token: secret, password: secret, service_role_key: secret })], { api_key: secret });
    const { labels } = previewValue(value);
    expect(JSON.stringify(labels).includes(secret)).toBe(false);
    expect(Object.keys(labels[0]).includes("token")).toBe(false);
    expect(Object.keys(labels[0]).includes("password")).toBe(false);
  });

  it("previewing and queueing make no network call", () => {
    const realFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = () => {
      calls += 1;
      throw new Error("no network in the import");
    };
    try {
      const labels = previewValue(fixture).labels;
      appendOsLabels([], labels, TEMPLATE);
    } finally {
      globalThis.fetch = realFetch;
    }
    expect(calls).toBe(0);
  });

  it("a queued OS label changed after import is refused before printing", () => {
    const queue = appendOsLabels([], previewValue(fixture).labels, TEMPLATE).queue;
    const altered = queue.map((entry, i) => (i === 0 ? { ...entry, qty: 2 } : entry));
    expect(() => validateOsQueue(altered)).toThrow();
  });
});
