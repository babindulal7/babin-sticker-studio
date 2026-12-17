// Import keeps a saved product link: a changed or refused incoming link never erases the link an existing item has.
// A refused quantity is also never counted as half of an in-file duplicate.
import { describe, it, expect } from "vitest";
import { analyzeImport, applyQrLinkMode } from "../src/utils/importUtils.js";

const validate = (url) => (String(url).startsWith("https://") ? { ok: true, url } : { ok: false });
const SAVED = "https://a.example/x";

const existingChangedToBad = {
  _changeType: "update",
  qr_url: "http://bad.example",
  _fieldChanges: { qr_url: { from: SAVED, to: "http://bad.example" } },
};
const existingChangedToGood = {
  _changeType: "update",
  qr_url: "https://b.example/y",
  _fieldChanges: { qr_url: { from: SAVED, to: "https://b.example/y" } },
};

describe("applyQrLinkMode keeps saved links", () => {
  it("sku-only: an existing item keeps its saved link when the incoming link changes", () => {
    const [row] = applyQrLinkMode([existingChangedToGood], { mode: "sku-only", validate });
    expect(row.qr_url).toBe(SAVED);
  });

  it("keep-mapped: a refused incoming link leaves the saved link in place", () => {
    const [row] = applyQrLinkMode([existingChangedToBad], { mode: "keep-mapped", validate });
    expect(row.qr_url).toBe(SAVED);
  });

  it("keep-mapped: an accepted incoming link is used", () => {
    const [row] = applyQrLinkMode([existingChangedToGood], { mode: "keep-mapped", validate });
    expect(row.qr_url).toBe("https://b.example/y");
  });

  it("a new row gets no link when its own link is not used", () => {
    const newRow = { _changeType: "new", qr_url: "https://new.example", _fieldChanges: {} };
    const [skuOnly] = applyQrLinkMode([newRow], { mode: "sku-only", validate });
    expect(skuOnly.qr_url).toBe("");
    const [refused] = applyQrLinkMode([{ ...newRow, qr_url: "http://new.example" }], { mode: "keep-mapped", validate });
    expect(refused.qr_url).toBe("");
  });
});

describe("in-file duplicates ignore refused quantities", () => {
  it("a refused quantity is not the other half of a duplicate", () => {
    const analysis = analyzeImport({
      rawData: [
        { sku: "X-1", name: "Tool", qty: "2.5" },
        { sku: "X-1", name: "Tool", qty: "1" },
      ],
      mapping: { sku: "sku", name: "name", quantity: "qty" },
      existingItems: [],
    });
    expect(analysis.summary.duplicateInFileCount).toBe(0);
  });
});
