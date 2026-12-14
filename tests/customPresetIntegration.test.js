import { describe, expect, it } from "vitest";
import { customGeometryFor, parseCustomTemplate } from "../src/utils/customTemplate.js";
import { addToQueue } from "../src/utils/queueAdd.js";
import { appendMultiSizeQueue, sizeCopyInfo } from "../src/utils/multiSizeQueue.js";

describe("custom preview and preset printing", () => {
  const item = { id: "cam", sku: "CAM", name: "Camera", category: "Camera" };

  it("round-trips a custom shape without treating it as a printable preset", () => {
    const result = customGeometryFor({ shape: "circle", w: 50, h: 50 });
    expect(result.ok).toBe(true);
    expect(parseCustomTemplate(result.id)).toMatchObject({ shape: "circle", w: 50, h: 50 });
    expect(() =>
      addToQueue([], {
        item,
        templateId: result.id,
        count: 1,
        sequenceConfig: { enabled: false },
        options: {},
      })
    ).toThrow(/preview-only/);
  });

  it("keeps old copy ranges and adds distinct ranges for mixed shape presets", () => {
    expect(sizeCopyInfo(1001)).toEqual({ templateId: "t1", ordinal: 1 });
    const result = appendMultiSizeQueue([], { item, templateIds: ["tsq", "tcr", "tov"], qty: 1 });
    expect(result.queue.map((entry) => entry.templateId)).toEqual(["tsq", "tcr", "tov"]);
    expect(new Set(result.queue.map((entry) => entry.copyOffset)).size).toBe(3);
  });
});
