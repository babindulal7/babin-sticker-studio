// An item with a serial number is one physical unit: copies above 1 of it are refused on every path that gives a queue line
// its quantity. A numbered series is not copies, and it keeps its own rule.
import { describe, it, expect } from "vitest";
import { isSerialized, serializedCopiesError } from "../src/utils/serialUnits.js";
import { addToQueue } from "../src/utils/queueAdd.js";
import { maxQueueQuantity, queueQuantity } from "../src/utils/queueEditing.js";
import { appendMultiSizeQueue } from "../src/utils/multiSizeQueue.js";
import { appendLibraryBatch } from "../src/utils/libraryBatch.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { analyzeImport } from "../src/utils/importUtils.js";

const serialized = {
  id: "s1",
  sku: "SN-1",
  name: "Serial Lens",
  category: "Lens",
  serial_number: "S-4471",
  quantity: "1",
};
const plain = { id: "p1", sku: "PL-1", name: "Plain Cable", category: "Cable", serial_number: "", quantity: "3" };
const copies = { enabled: false };
const numbered = { enabled: true };
const REFUSED = /prints one label/;

describe("the serial number of an item", () => {
  it("counts only a serial that is not blank", () => {
    expect(isSerialized({ serial_number: "S-1" })).toBe(true);
    expect(isSerialized({ serial_number: "   " })).toBe(false);
    expect(isSerialized({ serial_number: "" })).toBe(false);
    expect(isSerialized({})).toBe(false);
    expect(isSerialized(undefined)).toBe(false);
  });
});

describe("the refusal for copies above 1", () => {
  it("refuses copies of a serialized item, and allows one label or a numbered series", () => {
    expect(serializedCopiesError(serialized, 1)).toBeNull();
    expect(serializedCopiesError(plain, 3)).toBeNull();
    expect(serializedCopiesError(serialized, 2)).toBe(
      "SN-1 has a serial number, so it prints one label. Set its copies to 1."
    );
    expect(serializedCopiesError(serialized, 2, true)).toBeNull();
    expect(serializedCopiesError({ serial_number: "S-1" }, 2)).toBe(
      "This item has a serial number, so it prints one label. Set its copies to 1."
    );
  });
});

describe("the print queue refuses copies of a serialized item", () => {
  it("refuses a new line above 1, and a merge that would make one", () => {
    expect(() =>
      addToQueue([], { item: serialized, templateId: "t3", count: 2, sequenceConfig: copies, options: {} })
    ).toThrow(REFUSED);
    const { queue } = addToQueue([], {
      item: serialized,
      templateId: "t3",
      count: 1,
      sequenceConfig: copies,
      options: {},
    });
    expect(() =>
      addToQueue(queue, { item: serialized, templateId: "t3", count: 1, sequenceConfig: copies, options: {} })
    ).toThrow(REFUSED);
    // The queue is not changed by a refused add.
    expect(queue).toHaveLength(1);
    expect(queue[0].qty).toBe(1);
  });

  it("allows a numbered series of a serialized item, and copies of a plain item", () => {
    expect(
      addToQueue([], { item: serialized, templateId: "t3", count: 3, sequenceConfig: numbered, options: {} }).added
    ).toBe(3);
    expect(addToQueue([], { item: plain, templateId: "t3", count: 3, sequenceConfig: copies, options: {} }).added).toBe(
      3
    );
  });

  it("caps a serialized line at one label, and leaves a numbered line its own limit", () => {
    const line = { item: serialized, templateId: "t3", qty: 1, sequenceConfig: copies, options: {} };
    expect(maxQueueQuantity(line)).toBe(1);
    expect(() => queueQuantity(line, 2)).toThrow(REFUSED);
    expect(queueQuantity(line, 1).qty).toBe(1);
    const series = { ...line, sequenceConfig: numbered };
    expect(maxQueueQuantity(series)).toBe(500);
    expect(queueQuantity(series, 3).qty).toBe(3);
  });

  it("refuses a size of a multi-size add that would print copies, and allows one label per size", () => {
    expect(() =>
      appendMultiSizeQueue([], {
        item: serialized,
        templateIds: ["t1", "t2"],
        qtyBySize: { t1: 2, t2: 1 },
        options: {},
      })
    ).toThrow(REFUSED);
    expect(
      appendMultiSizeQueue([], { item: serialized, templateIds: ["t1", "t2"], qty: 1, options: {} }).sizesAdded
    ).toBe(2);
  });

  it("refuses a Library batch that would print copies, and allows a numbered inventory series", () => {
    expect(() =>
      appendLibraryBatch([], [{ item: serialized, sizes: ["t3"], mode: "copies", quantities: { t3: 2 } }], {}, [])
    ).toThrow(REFUSED);
    const result = appendLibraryBatch(
      [],
      [{ item: { ...serialized, quantity: "3" }, sizes: ["t3"], mode: "inventory" }],
      {},
      []
    );
    expect(result.added).toBe(3);
  });
});

describe("a print job refuses copies of a serialized item, even from a queue saved before the rule", () => {
  it("blocks the job and says why", () => {
    const plan = planJob(
      [{ item: serialized, templateId: "t3", qty: 2, sequenceConfig: copies, options: {}, copies: true }],
      { paperSize: "A4" }
    );
    expect(plan.ok).toBe(false);
    expect(plan.errors.join(" ")).toContain("SN-1 has a serial number, so it prints one label. Set its copies to 1.");
  });
});

describe("the spreadsheet import refuses copies above 1 of a serialized item", () => {
  const mapping = { name: "name", sku: "sku", serial_number: "serial", copies: "copies" };

  it("refuses a row whose item would have a serial and asks for copies, and says why", () => {
    const result = analyzeImport({
      rawData: [{ name: "Serial Lens", sku: "SN-1", serial: "S-4471", copies: "2" }],
      mapping,
      existingItems: [],
    });
    const [row] = result.preparedRows;
    expect(row._changeType).toBe("invalid");
    expect(row._error).toBe("Row 1: SN-1 has a serial number, so it prints one label. Set its copies to 1.");
    expect(result.summary.invalidCount).toBe(1);
  });

  it("keeps a row with one copy, a row without a serial, and a blank copies cell", () => {
    const result = analyzeImport({
      rawData: [
        { name: "One Copy", sku: "SN-1", serial: "S-1", copies: "1" },
        { name: "No Serial", sku: "PL-1", serial: "", copies: "2" },
        { name: "Blank", sku: "SN-2", serial: "S-2", copies: "" },
      ],
      mapping,
      existingItems: [],
    });
    expect(result.preparedRows.map((r) => r._changeType)).toEqual(["new", "new", "new"]);
  });

  it("takes the serial an existing item keeps when the row leaves it blank", () => {
    const existing = [{ id: "x", sku: "SN-1", name: "Serial Lens", category: "Lens", serial_number: "S-4471" }];
    const result = analyzeImport({
      rawData: [{ name: "Serial Lens", sku: "SN-1", serial: "", copies: "2" }],
      mapping,
      existingItems: existing,
    });
    expect(result.preparedRows[0]._changeType).toBe("invalid");
    expect(result.preparedRows[0]._error).toContain("has a serial number, so it prints one label");
  });

  it("does not count a refused row as a duplicate of the row that is imported", () => {
    const result = analyzeImport({
      rawData: [
        { name: "Serial Lens", sku: "SN-1", serial: "S-1", copies: "2" },
        { name: "Serial Lens", sku: "SN-1", serial: "S-1", copies: "" },
      ],
      mapping,
      existingItems: [],
    });
    expect(result.summary.duplicateInFileCount).toBe(0);
    expect(result.preparedRows[1]._changeType).toBe("new");
    expect(result.preparedRows[1]._isDuplicateInFile).toBe(false);
  });
});
