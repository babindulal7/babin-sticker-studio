import { describe, it, expect } from "vitest";
import { addToQueue } from "../src/utils/queueAdd.js";

const item = { id: "1", sku: "CAM-FX3", name: "Camera" };
const line = (extra) => ({
  item,
  templateId: "t3",
  count: 3,
  sequenceConfig: { enabled: true },
  options: { theme: "light", codeType: "qr" },
  ...extra,
});

describe("addToQueue", () => {
  it("does not number units that do not exist when the whole set is queued twice", () => {
    const first = addToQueue([], line({ wholeSet: true }));
    const second = addToQueue(first.queue, line({ wholeSet: true }));
    expect(second.added).toBe(0);
    expect(second.queue).toEqual(first.queue);
  });

  it("tops a reduced line back up to the whole set", () => {
    const [entry] = addToQueue([], line()).queue;
    const result = addToQueue([{ ...entry, qty: 1 }], line({ wholeSet: true }));
    expect(result.added).toBe(2);
    expect(result.queue[0].qty).toBe(3);
  });

  it("still adds the counts when more labels are asked for", () => {
    const first = addToQueue([], line());
    const second = addToQueue(first.queue, line());
    expect(second.queue[0].qty).toBe(6);
    expect(first.queue[0].qty).toBe(3);
  });
});
