import { describe, it, expect } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isExactQueue, pollUntil, readCommittedQueue, QUEUE_KEY } from "../scripts/lib/packagedQueueSync.mjs";

const line = (sku = "CAM-FX3-01", qty = 1) => ({ item: { id: "demo-1", sku }, templateId: "t3", qty });
const text = (...lines) => JSON.stringify(lines);

describe("pollUntil: waits for the saved value instead of racing it", () => {
  it("returns only the value that satisfies the condition, not the earlier first-load value", async () => {
    // The app saves "[]" at first load and the real queue a moment after the click.
    const reads = ["[]", "[]", "[]", text(line())];
    let calls = 0;
    const value = await pollUntil(
      async () => reads[Math.min(calls++, reads.length - 1)],
      (v) => isExactQueue(v, "CAM-FX3-01"),
      { intervalMs: 1, timeoutMs: 2000 }
    );
    expect(JSON.parse(value)).toHaveLength(1);
    expect(calls).toBe(4);
  });

  it("does not return on the first read just because the read is asynchronous", async () => {
    let calls = 0;
    const value = await pollUntil(
      () => Promise.resolve(++calls < 3 ? null : "done"),
      (v) => v === "done",
      { intervalMs: 1, timeoutMs: 2000 }
    );
    expect(value).toBe("done");
    expect(calls).toBe(3);
  });

  it("fails with the last value seen when the condition never holds, so a stale queue is never accepted", async () => {
    await expect(
      pollUntil(
        async () => "[]",
        (v) => isExactQueue(v, "CAM-FX3-01"),
        { intervalMs: 1, timeoutMs: 40, label: "the queue" }
      )
    ).rejects.toThrow(/waiting for the queue; last value: "\[\]"/);
  });

  it("propagates a failing read instead of treating it as a pass", async () => {
    await expect(
      pollUntil(
        async () => {
          throw new Error("window closed");
        },
        () => true,
        { intervalMs: 1, timeoutMs: 50 }
      )
    ).rejects.toThrow("window closed");
  });
});

describe("isExactQueue: exactly one expected line, no weaker match", () => {
  it("accepts one CAM-FX3-01 line", () => expect(isExactQueue(text(line()), "CAM-FX3-01")).toBe(true));
  it("rejects the empty first-load queue", () => expect(isExactQueue("[]", "CAM-FX3-01")).toBe(false));
  it("rejects two lines, a different SKU, a different quantity and unreadable values", () => {
    expect(isExactQueue(text(line(), line()), "CAM-FX3-01")).toBe(false);
    expect(isExactQueue(text(line("LNS-SIG-2470")), "CAM-FX3-01")).toBe(false);
    expect(isExactQueue(text(line("CAM-FX3-01", 2)), "CAM-FX3-01")).toBe(false);
    expect(isExactQueue("{not json", "CAM-FX3-01")).toBe(false);
    expect(isExactQueue(null, "CAM-FX3-01")).toBe(false);
    expect(isExactQueue(undefined, "CAM-FX3-01")).toBe(false);
    expect(isExactQueue('{"item":{"sku":"CAM-FX3-01"}}', "CAM-FX3-01")).toBe(false);
  });
});

describe("readCommittedQueue: what is really in the save file", () => {
  async function profile(contents) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "babin-queue-sync-test-"));
    if (contents !== undefined) await fs.writeFile(path.join(dir, "app-storage.json"), contents);
    return dir;
  }

  it("returns the queue text saved by the app", async () => {
    const dir = await profile(JSON.stringify({ [QUEUE_KEY]: text(line()), other: "x" }));
    try {
      expect(isExactQueue(await readCommittedQueue(dir), "CAM-FX3-01")).toBe(true);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("returns null for a missing file, a missing key, a damaged file and a non-text value", async () => {
    const dirs = [
      await profile(undefined),
      await profile(JSON.stringify({ other: "x" })),
      await profile("{broken"),
      await profile(JSON.stringify({ [QUEUE_KEY]: [line()] })),
    ];
    try {
      for (const dir of dirs) expect(await readCommittedQueue(dir)).toBeNull();
    } finally {
      await Promise.all(dirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
    }
  });

  it("shows an uncommitted queue as not committed, which the rehearsal treats as a failure", async () => {
    const dir = await profile(JSON.stringify({ [QUEUE_KEY]: "[]" }));
    try {
      expect(isExactQueue(await readCommittedQueue(dir), "CAM-FX3-01")).toBe(false);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
