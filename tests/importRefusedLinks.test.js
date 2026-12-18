// The import preview names every link it will not use, so a bad product link is never dropped without a word.
import { describe, it, expect } from "vitest";
import { refusedQrLinks } from "../src/utils/importUtils.js";
import { validateCustomQrUrl } from "../src/utils/qrIdentity.js";

const SAVED = "https://babinrentals.com/products/fx3";
const rows = [
  { _selected: true, _changeType: "new", sku: "CAM-1", name: "FX3", qr_url: "http://babinrentals.com/products/fx3" },
  { _selected: true, _changeType: "new", sku: "CAM-2", name: "FX6", qr_url: "https://babinrentals.com/products/fx6" },
  { _selected: true, _changeType: "new", sku: "CAM-3", name: "A7S", qr_url: "" },
  {
    _selected: true,
    _changeType: "update",
    sku: "CAM-4",
    name: "FX3 body",
    qr_url: "babinrentals products fx3",
    _fieldChanges: { qr_url: { from: SAVED, to: "babinrentals products fx3" } },
  },
  { _selected: true, _changeType: "update", sku: "CAM-5", name: "Old", qr_url: "javascript:alert(1)" },
  { _selected: false, _changeType: "new", sku: "CAM-6", name: "Skipped", qr_url: "ftp://x" },
  { _selected: true, _changeType: "invalid", sku: "", name: "Broken", qr_url: "nope" },
];

describe("refusedQrLinks", () => {
  it("lists new and changed links that are not valid HTTPS links", () => {
    const refused = refusedQrLinks(rows, { mode: "keep-mapped", validate: validateCustomQrUrl });
    expect(refused.map((r) => r.sku)).toEqual(["CAM-1", "CAM-4"]);
    expect(refused[0]).toMatchObject({ isNew: true, url: "http://babinrentals.com/products/fx3" });
    expect(refused[1]).toMatchObject({ isNew: false });
  });

  it("does not list an unchanged saved link, an unticked row or an invalid row", () => {
    const skus = refusedQrLinks(rows, { mode: "dual-purpose", validate: validateCustomQrUrl }).map((r) => r.sku);
    expect(skus).not.toContain("CAM-5");
    expect(skus).not.toContain("CAM-6");
    expect(skus).not.toContain("");
  });

  it("lists nothing in SKU-only mode, which leaves links off on purpose", () => {
    expect(refusedQrLinks(rows, { mode: "sku-only", validate: validateCustomQrUrl })).toEqual([]);
  });

  it("copes with no rows", () => {
    expect(refusedQrLinks(undefined, { mode: "keep-mapped", validate: validateCustomQrUrl })).toEqual([]);
  });
});
