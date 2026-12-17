import { afterEach, describe, expect, it, vi } from "vitest";
import { randomUuid } from "../src/utils/randomId.js";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("randomUuid", () => {
  it("uses crypto.randomUUID when the page has it (https or localhost)", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "11111111-2222-4333-8444-555555555555" });
    expect(randomUuid()).toBe("11111111-2222-4333-8444-555555555555");
  });

  it("builds a v4 UUID from getRandomValues when randomUUID is missing (plain http)", () => {
    vi.stubGlobal("crypto", { getRandomValues: (bytes) => bytes.fill(0xab) });
    expect(randomUuid()).toMatch(V4);
  });

  it("never throws when there is no Web Crypto at all", () => {
    vi.stubGlobal("crypto", undefined);
    const id = randomUuid();
    expect(typeof id).toBe("string");
    expect(id.length).toBeGreaterThan(0);
  });

  it("gives a different id on each call", () => {
    expect(randomUuid()).not.toBe(randomUuid());
  });
});
