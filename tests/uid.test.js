import { describe, it, expect, vi, afterEach } from "vitest";
import { uid } from "../src/config/tokens.js";

describe("uid", () => {
  afterEach(() => vi.restoreAllMocks());

  it("draws its characters from the platform CSPRNG, not Math.random", () => {
    const secure = vi.spyOn(globalThis.crypto, "getRandomValues");
    const predictable = vi.spyOn(Math, "random");
    const id = uid();
    expect(secure).toHaveBeenCalled();
    expect(predictable).not.toHaveBeenCalled();
    expect(id).toMatch(/^[0-9a-z]{8}$/);
  });

  it("gives a distinct id on each call", () => {
    const ids = new Set(Array.from({ length: 500 }, () => uid()));
    expect(ids.size).toBe(500);
  });
});
