// The desktop sidebar's collapsed state is remembered in localStorage. These run without a DOM, so the window is
// stood in for by a small object and removed again after each test.
import { afterEach, describe, expect, it } from "vitest";
import { NAV_COLLAPSED_KEY, readNavCollapsed, writeNavCollapsed } from "../src/components/shell/navCollapse.js";

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

function useWindow(localStorage) {
  globalThis.window = { localStorage };
}

afterEach(() => {
  delete globalThis.window;
});

describe("the sidebar collapse preference", () => {
  it("starts expanded where there is no window (server rendering)", () => {
    expect(readNavCollapsed()).toBe(false);
    expect(() => writeNavCollapsed(true)).not.toThrow();
  });

  it("remembers a collapsed sidebar and an expanded one", () => {
    const storage = memoryStorage();
    useWindow(storage);
    writeNavCollapsed(true);
    expect(storage.data.get(NAV_COLLAPSED_KEY)).toBe("1");
    expect(readNavCollapsed()).toBe(true);
    writeNavCollapsed(false);
    expect(storage.data.get(NAV_COLLAPSED_KEY)).toBe("0");
    expect(readNavCollapsed()).toBe(false);
  });

  it("treats any stored value other than 1 as expanded", () => {
    const storage = memoryStorage();
    storage.data.set(NAV_COLLAPSED_KEY, "yes please");
    useWindow(storage);
    expect(readNavCollapsed()).toBe(false);
  });

  it("starts expanded, without failing, when storage is blocked", () => {
    useWindow({
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    });
    expect(readNavCollapsed()).toBe(false);
    expect(() => writeNavCollapsed(true)).not.toThrow();
  });
});
