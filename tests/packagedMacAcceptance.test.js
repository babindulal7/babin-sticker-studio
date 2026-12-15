import { describe, it, expect, vi } from "vitest";
import "./helpers/nodeRequire.js";
import { isolatePackagedMacAcceptance } from "../electron/packagedMacAcceptance.cjs";

describe("packaged Mac acceptance isolation", () => {
  it("leaves ordinary application startup unchanged", () => {
    const app = { isPackaged: true, setPath: vi.fn() };
    expect(isolatePackagedMacAcceptance(app, {}, "darwin")).toBe(false);
    expect(app.setPath).not.toHaveBeenCalled();
  });

  it("rejects a smoke request outside the explicit local or dedicated runner scope", () => {
    const app = { isPackaged: true, setPath: vi.fn() };
    expect(() =>
      isolatePackagedMacAcceptance(app, { STICKER_PACKAGED_SMOKE_ROOT: "/invalid" }, "darwin")
    ).toThrow();
    expect(app.setPath).not.toHaveBeenCalled();
  });

  it("rejects an invalid path before setting any profile location", () => {
    const app = { isPackaged: true, setPath: vi.fn() };
    expect(() =>
      isolatePackagedMacAcceptance(
        app,
        { STICKER_PACKAGED_SMOKE_ROOT: "relative", STICKER_LOCAL_PACKAGED_SMOKE: "1" },
        "darwin"
      )
    ).toThrow();
    expect(app.setPath).not.toHaveBeenCalled();
  });
});
