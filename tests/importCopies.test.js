import { describe, it, expect } from "vitest";
import {
  APP_FIELDS,
  COPIES_FIELD,
  analyzeImport,
  autoMapHeaders,
  mergeImportedItems,
  parseCopies,
} from "../src/utils/importUtils.js";
import { mappingProblems } from "../src/utils/importRows.js";
import { copiesLabelTotal, copiesRowsToQueue, queueImportedCopies } from "../src/utils/importCopies.js";
import { preferredSizes } from "../src/utils/libraryBatch.js";
import { defaultQueueOptions } from "../src/utils/queueAdd.js";

const mapping = { name: "Name", sku: "SKU", category: "Category", copies: "Copies" };

// Runs an import the way the app does: analyse the rows, then merge the selected ones into the library.
function importRows(rawData, existingItems = [], map = mapping) {
  const analysis = analyzeImport({ rawData, mapping: map, existingItems });
  const items = mergeImportedItems({ existingItems, preparedRows: analysis.preparedRows });
  return { analysis, items };
}

describe("copies cell", () => {
  it("a blank cell prints one label, and a whole number from 1 to 500 is taken as it is", () => {
    expect(parseCopies("")).toEqual({ copies: 1 });
    expect(parseCopies("   ")).toEqual({ copies: 1 });
    expect(parseCopies(undefined)).toEqual({ copies: 1 });
    expect(parseCopies("3")).toEqual({ copies: 3 });
    expect(parseCopies(" 007 ")).toEqual({ copies: 7 });
    expect(parseCopies("500")).toEqual({ copies: 500 });
  });

  it("reports zero, too many, fractions, signs and words instead of guessing", () => {
    for (const bad of ["0", "501", "2.5", "-1", "three", "3 copies"]) {
      expect(parseCopies(bad).error).toMatch(/whole number from 1 to 500/);
    }
    expect(parseCopies("three").error).toContain('"three"');
  });

  it("shortens a long bad value in the message", () => {
    const { error } = parseCopies("x".repeat(60));
    expect(error).toContain("…");
    expect(error.length).toBeLessThan(90);
  });
});

describe("copies column mapping", () => {
  it("maps a Copies or Print Copies header to copies, never to the stock quantity", () => {
    expect(autoMapHeaders(["Name", "SKU", "Copies"]).copies).toBe("Copies");
    expect(autoMapHeaders(["Name", "SKU", "Print Copies"]).copies).toBe("Print Copies");
    const onlyQuantity = autoMapHeaders(["Name", "SKU", "Quantity"]);
    expect(onlyQuantity.quantity).toBe("Quantity");
    expect(onlyQuantity.copies).toBeUndefined();
  });

  it("flags one column given to both the quantity and the copies", () => {
    const problems = mappingProblems(
      { name: "Name", sku: "SKU", quantity: "Qty", copies: "Qty" },
      ["Name", "SKU", "Qty"],
      [...APP_FIELDS, COPIES_FIELD]
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/used for more than one field: Quantity, Copies to print/);
  });
});

describe("copies on the preview rows", () => {
  it("carries each row's copies on the preview and keeps them out of the library item", () => {
    const { analysis, items } = importRows([
      { Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "3" },
      { Name: "Cable", SKU: "CP-2", Category: "Cable", Copies: "" },
    ]);
    expect(analysis.preparedRows.map((r) => r._copies)).toEqual([3, 1]);
    expect(items.map((i) => i.sku)).toEqual(["CP-1", "CP-2"]);
    for (const item of items) {
      expect(Object.keys(item).filter((k) => k.startsWith("_"))).toEqual([]);
      expect(item).not.toHaveProperty("copies");
    }
  });

  it("reports a bad copies value as an invalid row and imports nothing from that row", () => {
    const { analysis, items } = importRows([
      { Name: "Bad", SKU: "CP-1", Category: "Lens", Copies: "0" },
      { Name: "Good", SKU: "CP-2", Category: "Lens", Copies: "2" },
    ]);
    expect(analysis.summary.invalidCount).toBe(1);
    expect(analysis.invalidRows[0]._error).toBe('Row 1: Copies must be a whole number from 1 to 500, not "0".');
    expect(items.map((i) => i.sku)).toEqual(["CP-2"]);
  });

  it("without a copies column no row has copies to queue", () => {
    const { analysis } = importRows([{ Name: "Tag", SKU: "CP-1", Category: "Lens" }], [], {
      name: "Name",
      sku: "SKU",
      category: "Category",
    });
    expect(analysis.preparedRows[0]._copies).toBeNull();
    expect(copiesRowsToQueue(analysis.preparedRows)).toEqual([]);
    expect(queueImportedCopies([], analysis.preparedRows, [])).toEqual({ queue: [], added: 0 });
  });
});

describe("queueing the copies", () => {
  it("queues each row at its copies, at its first saved size, and marks several copies as copies", () => {
    const { analysis, items } = importRows([
      { Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "3" },
      { Name: "Cable", SKU: "CP-2", Category: "Cable", Copies: "" },
    ]);
    const { queue, added } = queueImportedCopies([], analysis.preparedRows, items);
    expect(added).toBe(4);
    expect(queue).toHaveLength(2);
    const [tag, cable] = queue;
    expect(tag.item.sku).toBe("CP-1");
    expect(tag).toMatchObject({
      templateId: preferredSizes(items[0])[0],
      qty: 3,
      copies: true,
      sequenceConfig: { enabled: false },
    });
    expect(cable.item.sku).toBe("CP-2");
    expect(cable).toMatchObject({
      templateId: preferredSizes(items[1])[0],
      qty: 1,
      sequenceConfig: { enabled: false },
    });
    expect(cable).not.toHaveProperty("copies");
  });

  it("queues only selected rows, and one row per SKU as the inventory merge keeps it", () => {
    const { analysis, items } = importRows([
      { Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "2" },
      { Name: "Sony tag again", SKU: "cp-1", Category: "Lens", Copies: "9" },
      { Name: "Cable", SKU: "CP-2", Category: "Cable", Copies: "4" },
    ]);
    // The second CP-1 row is unselected by default; unselect CP-2 too.
    analysis.preparedRows[2]._selected = false;
    const rows = copiesRowsToQueue(analysis.preparedRows);
    expect(rows.map((r) => r.sku)).toEqual(["CP-1"]);
    expect(copiesLabelTotal(rows)).toBe(2);
    const { queue, added } = queueImportedCopies([], analysis.preparedRows, items);
    expect(added).toBe(2);
    expect(queue.map((q) => [q.item.sku, q.qty])).toEqual([["CP-1", 2]]);
  });

  it("refuses a Rental OS unit and leaves the queue as it was", () => {
    const existing = [
      { id: "os-unit:7", sku: "OS-7", name: "OS camera", category: "Camera", quantity: "1", osUnitId: 7 },
    ];
    const { analysis, items } = importRows(
      [{ Name: "OS camera", SKU: "OS-7", Category: "Camera", Copies: "2" }],
      existing
    );
    const queue = [];
    expect(() => queueImportedCopies(queue, analysis.preparedRows, items)).toThrow(/Rental OS unit/);
    expect(queue).toEqual([]);
  });

  it("does not double a line the queue already holds with the same copies", () => {
    const first = importRows([{ Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "3" }]);
    const queued = queueImportedCopies([], first.analysis.preparedRows, first.items).queue;
    const again = importRows([{ Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "3" }], first.items);
    const result = queueImportedCopies(queued, again.analysis.preparedRows, again.items);
    expect(result.added).toBe(0);
    expect(result.queue).toHaveLength(1);
  });

  it("refuses a batch that would pass 10,000 labels, and changes nothing", () => {
    const full = Array.from({ length: 20 }, (_, i) => ({
      item: { id: `full-${i}`, sku: `FULL-${i}`, name: "Full", category: "Other" },
      templateId: "t1",
      qty: 500,
      sequenceConfig: { enabled: false },
      options: {},
    }));
    const { analysis, items } = importRows([{ Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "3" }]);
    expect(() => queueImportedCopies(full, analysis.preparedRows, items)).toThrow(/10,000/);
    expect(full).toHaveLength(20);
  });
});

describe("queue lines match the Library's", () => {
  const settings = { defaultTheme: "light", defaultCodeType: "qr" };

  it("a line the Library made at the saved settings is neither refused nor doubled", () => {
    const { analysis, items } = importRows([{ Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "" }]);
    const libraryLine = {
      item: { ...items[0] },
      templateId: preferredSizes(items[0])[0],
      qty: 1,
      sequenceConfig: { enabled: false },
      options: defaultQueueOptions(settings),
    };
    const result = queueImportedCopies([libraryLine], analysis.preparedRows, items, settings);
    expect(result.added).toBe(0);
    expect(result.queue).toHaveLength(1);
  });

  it("copies lines carry the saved theme and code type", () => {
    const saved = { defaultTheme: "dark", defaultCodeType: "none" };
    const { analysis, items } = importRows([{ Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "3" }]);
    const { queue } = queueImportedCopies([], analysis.preparedRows, items, saved);
    expect(queue[0].options).toEqual({ theme: "dark", codeType: "none" });
  });

  it("a line made at other saved settings is added as a separate line with a warning", () => {
    const { analysis, items } = importRows([{ Name: "Sony tag", SKU: "CP-1", Category: "Lens", Copies: "1" }]);
    const darkLine = {
      item: { ...items[0] },
      templateId: preferredSizes(items[0])[0],
      qty: 1,
      sequenceConfig: { enabled: false },
      options: defaultQueueOptions({ defaultTheme: "dark" }),
    };
    const res = queueImportedCopies([darkLine], analysis.preparedRows, items, settings);
    expect(res.added).toBe(1);
    expect(res.queue).toHaveLength(2);
    expect(res.warnings.join(" ")).toMatch(/already has another queued line/i);
  });
});

describe("invalid rows are not duplicates", () => {
  it("a bad copies cell or a missing name does not make a valid row a duplicate", () => {
    const badCopies = importRows([
      { Name: "Bad", SKU: "CP-1", Category: "Lens", Copies: "0" },
      { Name: "Good", SKU: "CP-1", Category: "Lens", Copies: "2" },
    ]);
    expect(badCopies.analysis.summary.invalidCount).toBe(1);
    expect(badCopies.analysis.summary.duplicateInFileCount).toBe(0);
    expect(badCopies.analysis.preparedRows[1]._isDuplicateInFile).toBe(false);
    expect(badCopies.items.map((i) => i.name)).toEqual(["Good"]);

    const unnamed = importRows([
      { Name: "", SKU: "CP-2", Category: "Lens", Copies: "1" },
      { Name: "Good", SKU: "CP-2", Category: "Lens", Copies: "1" },
    ]);
    expect(unnamed.analysis.summary.duplicateInFileCount).toBe(0);
    expect(unnamed.items.map((i) => i.name)).toEqual(["Good"]);
  });

  it("two valid rows for one SKU are still a duplicate", () => {
    const { analysis } = importRows([
      { Name: "Tag", SKU: "CP-3", Category: "Lens", Copies: "1" },
      { Name: "Tag again", SKU: "CP-3", Category: "Lens", Copies: "1" },
    ]);
    expect(analysis.summary.duplicateInFileCount).toBe(2);
  });
});

describe("the import's own label total", () => {
  const rowsOf = (count, copies) =>
    Array.from({ length: count }, (_, i) => ({
      Name: `Bulk ${i}`,
      SKU: `BULK-${i}`,
      Category: "Lens",
      Copies: copies,
    }));

  it("refuses copies that alone pass the batch limit, and says what to change", () => {
    const { analysis, items } = importRows(rowsOf(21, "500"));
    expect(() => queueImportedCopies([], analysis.preparedRows, items)).toThrow(/The copies add 10500 labels/);
  });

  it("accepts exactly the limit", () => {
    const { analysis, items } = importRows(rowsOf(20, "500"));
    const { queue, added } = queueImportedCopies([], analysis.preparedRows, items);
    expect(added).toBe(10000);
    expect(queue).toHaveLength(20);
  });

  it("indexes items and queued rows in linear time for large batches", () => {
    const { analysis, items } = importRows(rowsOf(2500, "1"));
    const start = performance.now();
    const { queue, added } = queueImportedCopies([], analysis.preparedRows, items);
    const elapsed = performance.now() - start;
    expect(added).toBe(2500);
    expect(queue).toHaveLength(2500);
    expect(elapsed).toBeLessThan(2000);
  });
});

describe("queueing copies against the library", () => {
  it("returns at once when no row has copies, even if the library list holds an empty entry", () => {
    expect(queueImportedCopies([], [], [null])).toEqual({ queue: [], added: 0 });
  });

  it("queues a row against the first library item that has its SKU", () => {
    const first = { id: "first", sku: "DUP-1", name: "First tag", category: "Lens", quantity: 1 };
    const second = { id: "second", sku: "DUP-1", name: "Second tag", category: "Lens", quantity: 1 };
    const rows = [{ sku: "DUP-1", _selected: true, _changeType: "update", _copies: 2 }];
    const { queue, added } = queueImportedCopies([], rows, [first, second]);
    expect(added).toBe(2);
    expect(queue.map((line) => line.item.id)).toEqual(["first"]);
  });
});
