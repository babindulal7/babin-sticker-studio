import { describe, expect, it } from "vitest";
import {
  MANUAL_BATCH_LABEL_LIMIT,
  MANUAL_BATCH_ROW_LIMIT,
  mapManualBatchHeaders,
  prepareManualBatch,
  queueManualBatch,
} from "../src/utils/manualLabelBatch.js";

const LIBRARY = [{ id: "cam1", name: "Sony FX3", sku: "CAM-FX3-01", category: "Camera" }];
const OPTIONS = { theme: "light", codeType: "qr" };

// Roadmap fixture FX-1: five manual rows, leading-zero codes, unequal copy counts.
const FIVE_ROWS = [
  "Label text\tCode\tCorner word\tCopies",
  "Rack A\t0007\tRack\t2",
  "Rack B\t0008\tRack\t1",
  "Lens case\tBR-0010\tCase\t3",
  "Shelf 1\t00012\t\t",
  "Cable bin\tBIN-001\tBin\t5",
].join("\n");

describe("mapManualBatchHeaders", () => {
  it("finds the columns by common names, ignoring case, spaces and underscores", () => {
    expect(mapManualBatchHeaders(["Name", "SKU", "corner_word", "QTY"])).toEqual({
      title: "Name",
      code: "SKU",
      badge: "corner_word",
      copies: "QTY",
    });
  });

  it("leaves out a field whose column is missing", () => {
    expect(mapManualBatchHeaders(["Label", "Code"])).toEqual({ title: "Label", code: "Code" });
  });
});

describe("prepareManualBatch", () => {
  it("keeps leading zeros, pasted order and each row's copies", () => {
    const batch = prepareManualBatch(FIVE_ROWS, { items: LIBRARY });
    expect(batch.error).toBeUndefined();
    expect(batch.blocked).toEqual([]);
    expect(batch.lines.map((l) => [l.row, l.code, l.copies])).toEqual([
      [1, "0007", 2],
      [2, "0008", 1],
      [3, "BR-0010", 3],
      [4, "00012", 1],
      [5, "BIN-001", 5],
    ]);
    expect(batch.total).toBe(12);
    expect(batch.lines[3].badge).toBe("");
  });

  it("reads comma-separated text the same as tab-separated", () => {
    const csv = FIVE_ROWS.replace(/\t/g, ",");
    const fromCsv = prepareManualBatch(csv, { items: LIBRARY });
    const fromTabs = prepareManualBatch(FIVE_ROWS, { items: LIBRARY });
    expect(fromCsv.lines).toEqual(fromTabs.lines);
  });

  it("asks for the required columns by name", () => {
    const batch = prepareManualBatch("Title\tCopies\nRack A\t2", { items: LIBRARY });
    expect(batch.error).toContain('"Code"');
  });

  it("passes on a paste error", () => {
    expect(prepareManualBatch("   ").error).toBe("Paste the rows first.");
  });

  it("marks a Library SKU, a repeated code, bad copies and missing text on their rows", () => {
    const text = [
      "Text\tCode\tCopies",
      "Camera\tCAM-FX3-01\t1",
      "Rack A\tR-1\t2",
      "Rack A again\tr-1\t1",
      "Bad copies\tR-2\ttwo",
      "\tR-3\t1",
    ].join("\n");
    const batch = prepareManualBatch(text, { items: LIBRARY });
    const byRow = Object.fromEntries(batch.lines.map((l) => [l.row, l.problems.join(" ")]));
    expect(byRow[1]).toContain("already the SKU of");
    expect(byRow[2]).toBe("");
    expect(byRow[3]).toContain("already on row 2");
    expect(byRow[4]).toContain("Copies must be a whole number");
    expect(byRow[5]).toContain("Type the label text.");
    expect(batch.blocked[0]).toContain("the 4 rows");
    // Only the good row counts toward the total.
    expect(batch.total).toBe(2);
  });

  it("never treats a formula-like cell as anything but text", () => {
    const batch = prepareManualBatch("Text\tCode\n=1+1\tF-1\n@SUM(A1)\tF-2", { items: [] });
    expect(batch.lines.map((l) => l.title)).toEqual(["=1+1", "@SUM(A1)"]);
  });

  it("blocks a batch over the row or label limits", () => {
    const rows = Array.from({ length: MANUAL_BATCH_ROW_LIMIT + 1 }, (_, i) => `Row ${i}\tC-${i}\t1`);
    const tooMany = prepareManualBatch(["Text\tCode\tCopies", ...rows].join("\n"));
    expect(tooMany.blocked.join(" ")).toContain(`at most ${MANUAL_BATCH_ROW_LIMIT} rows`);

    const big = ["Text\tCode\tCopies", "A\tA-1\t300", "B\tB-1\t300"].join("\n");
    const tooBig = prepareManualBatch(big);
    expect(tooBig.total).toBe(600);
    expect(tooBig.blocked.join(" ")).toContain(`at most ${MANUAL_BATCH_LABEL_LIMIT}`);
  });
});

describe("queueManualBatch", () => {
  it("queues one manual line per row with its copies, in pasted order, and mints nothing", () => {
    const batch = prepareManualBatch(FIVE_ROWS, { items: LIBRARY });
    const { queue, added } = queueManualBatch([], batch, { templateId: "t2x", options: OPTIONS });
    expect(added).toBe(12);
    expect(queue.map((q) => [q.item.sku, q.qty, q.templateId, q.item.manual])).toEqual([
      ["0007", 2, "t2x", true],
      ["0008", 1, "t2x", true],
      ["BR-0010", 3, "t2x", true],
      ["00012", 1, "t2x", true],
      ["BIN-001", 5, "t2x", true],
    ]);
    expect(queue.every((q) => q.sequenceConfig.enabled === false)).toBe(true);
    expect(queue[0].copies).toBe(true);
    expect(queue[1].copies).toBeUndefined();
  });

  it("leaves the queue as it was when any row has a problem", () => {
    const before = [{ item: { sku: "X" }, templateId: "t2x", qty: 1, sequenceConfig: { enabled: false } }];
    const batch = prepareManualBatch("Text\tCode\nGood\tG-1\nBad\tCAM-FX3-01", { items: LIBRARY });
    expect(() => queueManualBatch(before, batch, { templateId: "t2x", options: OPTIONS })).toThrow(/Fix the row/);
    expect(before).toHaveLength(1);
  });

  it("adds to a line already queued for the same code instead of doubling it", () => {
    const batch = prepareManualBatch("Text\tCode\tCopies\nRack A\tR-1\t2");
    const first = queueManualBatch([], batch, { templateId: "t2x", options: OPTIONS });
    const second = queueManualBatch(first.queue, batch, { templateId: "t2x", options: OPTIONS });
    expect(second.queue).toHaveLength(1);
    expect(second.queue[0].qty).toBe(4);
  });

  it("refuses an error batch and an empty one", () => {
    expect(() => queueManualBatch([], prepareManualBatch(""), { templateId: "t2x", options: OPTIONS })).toThrow(
      "Paste the rows first."
    );
    expect(() => queueManualBatch([], null, { templateId: "t2x", options: OPTIONS })).toThrow();
  });
});
