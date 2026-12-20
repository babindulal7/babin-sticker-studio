// Deterministic synchronisation helpers for the packaged Mac rehearsal.
//
// Why this exists: Playwright's page.waitForFunction does not wait for a Promise returned by an async predicate. A
// Promise is truthy, so `waitForFunction(async () => false)` returns at once. The rehearsal used it to wait for the
// print queue to be saved, so it never waited, and it then read the "[]" that the app saves when it first loads.
// These helpers poll a real read from the node side, accept only a value that proves the condition, and fail with
// the last value seen when the deadline passes. The deadline is a limit, not the synchronisation method.
import fs from "node:fs/promises";
import path from "node:path";

export const QUEUE_KEY = "babin_sticker_queue";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function pollUntil(
  read,
  accept,
  { timeoutMs = 15000, intervalMs = 50, label = "the expected value" } = {}
) {
  const deadline = Date.now() + timeoutMs;
  let value;
  for (;;) {
    value = await read();
    if (accept(value)) return value;
    if (Date.now() >= deadline) {
      throw new Error(`Timed out after ${timeoutMs} ms waiting for ${label}; last value: ${JSON.stringify(value)}`);
    }
    await sleep(intervalMs);
  }
}

/** True when `raw` (the saved JSON text of the queue) holds exactly one line, for the given SKU. */
export function isExactQueue(raw, sku, quantity = 1) {
  if (typeof raw !== "string") return false;
  let queue;
  try {
    queue = JSON.parse(raw);
  } catch {
    return false;
  }
  return (
    Array.isArray(queue) &&
    queue.length === 1 &&
    queue[0]?.item?.sku === sku &&
    (parseInt(queue[0]?.qty, 10) || 1) === quantity
  );
}

/** The queue text committed to the save file in a profile folder (null when the file or key is missing). */
export async function readCommittedQueue(userDataDir) {
  let store;
  try {
    store = JSON.parse(await fs.readFile(path.join(userDataDir, "app-storage.json"), "utf8"));
  } catch {
    return null;
  }
  const value = store?.[QUEUE_KEY];
  return typeof value === "string" ? value : null;
}
