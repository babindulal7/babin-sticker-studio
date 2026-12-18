// Saved Free Designs must load back after a restart, and a store that cannot be read must not be
// treated as empty (the autosave would then write over it).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FREE_STORE_KEYS, loadFreeDesignState, saveFreeProjects } from "../src/utils/freeDesignStore.js";
import { createBlankDesign } from "../src/utils/freeDesignDoc.js";

let savedWindow;
let mem;

beforeEach(() => {
  savedWindow = globalThis.window;
  mem = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    },
  };
});

afterEach(() => {
  if (savedWindow === undefined) delete globalThis.window;
  else globalThis.window = savedWindow;
});

describe("loadFreeDesignState", () => {
  it("loads back the designs that were saved", async () => {
    const a = createBlankDesign({ id: "fd-a", name: "Case label", widthMm: 100, heightMm: 50 });
    const b = createBlankDesign({ id: "fd-b", name: "Cable wrap", widthMm: 98, heightMm: 15 });
    const saved = await saveFreeProjects([a, b]);
    expect(saved.ok).toBe(true);

    const state = await loadFreeDesignState();
    expect(state.ok).toBe(true);
    expect(state.projects.map((p) => p.id)).toEqual(["fd-a", "fd-b"]);
  });

  it("brings back the crash-recovery draft", async () => {
    const draft = createBlankDesign({ id: "fd-draft", name: "Unsaved", widthMm: 40, heightMm: 40 });
    mem.set(FREE_STORE_KEYS.recovery, JSON.stringify(draft));
    const state = await loadFreeDesignState();
    expect(state.recovery?.id).toBe("fd-draft");
  });

  it("reports a store it cannot read instead of calling it empty", async () => {
    mem.set(FREE_STORE_KEYS.projects, "{not json");
    const state = await loadFreeDesignState();
    expect(state.ok).toBe(false);
  });
});
