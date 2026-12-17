// A malformed custom logo must never throw while a sticker renders: its size simply cannot be read, so null comes back
// and the built-in logo's proportions are used.
import { describe, it, expect } from "vitest";
import { dataUrlImageAspect } from "../src/utils/imageAspect.js";

describe("dataUrlImageAspect on malformed logo data", () => {
  it("returns null for base64 with invalid characters instead of throwing", () => {
    expect(dataUrlImageAspect("data:image/png;base64,!!!not-base64!!!")).toBeNull();
  });

  it("returns null for a JPEG truncated inside its frame header", () => {
    const truncated = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11]).toString("base64");
    expect(dataUrlImageAspect(`data:image/jpeg;base64,${truncated}`)).toBeNull();
  });
});
