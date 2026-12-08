import { describe, it, expect } from "vitest";
import { TYPE_COLORS } from "../src/config/tokens.js";
import { TYPE_ICON_KEYS } from "../src/components/sticker/TypeBadge.jsx";

describe("type icons", () => {
  it("has a monochrome icon for every equipment type", () => {
    for (const type of Object.keys(TYPE_COLORS)) {
      expect(TYPE_ICON_KEYS, type).toContain(type);
    }
  });
});
