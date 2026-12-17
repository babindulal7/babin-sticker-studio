// Category looks: the sizes and appearance a new sticker of a category starts with in the Designer.
import { describe, it, expect } from "vitest";
import {
  EMPTY_CATEGORY_DESIGNS,
  categoryDraft,
  designCategory,
  mergeCategoryDesigns,
  readCategoryDesigns,
  sameLook,
  withCategoryLook,
} from "../src/utils/categoryDesigns.js";
import {
  applyProfileBackup,
  collectProfileBackup,
  collectProfileBackupWithNotes,
  profileBackupErrors,
} from "../src/utils/profileBackup.js";
import { STORE_KEYS } from "../src/config/tokens.js";

const CAMERA = { id: "a", sku: "CAM-A", name: "Camera A", category: "Camera" };
const LENS = { id: "b", sku: "LNS-B", name: "Lens B", category: "Lens" };
const CABLE = { id: "c", sku: "CBL-C", name: "SDI cable 5 m", category: "Accessories" };

const LOOK = {
  sizes: ["t3"],
  quantity: 7,
  options: {
    theme: "dark",
    codeType: "qr",
    logoPlacement: "hidden",
    fontScale: "large",
    qrConfig: { mode: "custom-url", customUrl: "https://example.test/only-this-item" },
  },
};

describe("designCategory", () => {
  it("uses the equipment type, and keeps cables apart because they have their own size", () => {
    expect(designCategory(CAMERA)).toBe("Camera");
    expect(designCategory(LENS)).toBe("Lens");
    expect(designCategory(CABLE)).toBe("Cable");
  });
});

describe("category looks", () => {
  const store = withCategoryLook(EMPTY_CATEGORY_DESIGNS, "Camera", LOOK);

  it("gives a new sticker of that category the look, with one copy, and other categories nothing", () => {
    const draft = categoryDraft(store, CAMERA);
    expect(draft.sizes).toEqual(["t3"]);
    expect(draft.quantity).toBe(1);
    expect(draft.options).toMatchObject({ theme: "dark", logoPlacement: "hidden", fontScale: "large" });
    expect(categoryDraft(store, LENS)).toBeNull();
    expect(categoryDraft(EMPTY_CATEGORY_DESIGNS, CAMERA)).toBeNull();
    expect(categoryDraft(null, CAMERA)).toBeNull();
  });

  it("never stores a product's own web address or its copies", () => {
    const text = JSON.stringify(store);
    expect(text).not.toContain("example.test");
    expect(text).not.toContain("custom-url");
    expect(store.looks.Camera).not.toHaveProperty("quantity");
  });

  it("survives a save and a read, and does not change the store it is given", () => {
    expect(readCategoryDesigns(JSON.parse(JSON.stringify(store)))).toEqual(store);
    expect(EMPTY_CATEGORY_DESIGNS.looks).toEqual({});
    expect(withCategoryLook(store, "Camera", null).looks).toEqual({});
    expect(store.looks).toHaveProperty("Camera");
  });

  it("reads nothing saved as no looks, and refuses a value it does not know", () => {
    expect(readCategoryDesigns(null)).toEqual(EMPTY_CATEGORY_DESIGNS);
    for (const bad of [
      [],
      "x",
      { version: 2, looks: {} },
      { version: 1, looks: [] },
      { version: 1, looks: { Camera: { sizes: ["no-such-size"], options: {} } } },
      { version: 1, looks: { "": { sizes: ["t3"], options: {} } } },
    ]) {
      expect(() => readCategoryDesigns(bad), JSON.stringify(bad)).toThrow();
    }
  });

  it("refuses to set a look the store could not keep", () => {
    expect(() => withCategoryLook(store, "Lens", { ...LOOK, sizes: [] })).toThrow();
  });

  it("knows when a design is the saved look, whatever its copies or its product's web address", () => {
    expect(sameLook(store.looks.Camera, LOOK)).toBe(true);
    expect(sameLook(store.looks.Camera, { ...LOOK, quantity: 1 })).toBe(true);
    expect(sameLook(store.looks.Camera, { ...LOOK, options: { ...LOOK.options, theme: "light" } })).toBe(false);
    expect(sameLook(store.looks.Camera, { ...LOOK, sizes: ["t2x"] })).toBe(false);
  });

  it("joins two stores: the backup's look wins, and looks only this computer has stay", () => {
    const local = withCategoryLook(store, "Lens", { ...LOOK, options: { ...LOOK.options, theme: "light" } });
    const incoming = withCategoryLook(EMPTY_CATEGORY_DESIGNS, "Camera", {
      ...LOOK,
      options: { ...LOOK.options, theme: "warning" },
    });
    const joined = mergeCategoryDesigns(local, incoming);
    expect(joined.looks.Camera.options.theme).toBe("warning");
    expect(joined.looks.Lens.options.theme).toBe("light");
  });
});

describe("category looks in a backup file", () => {
  const store = withCategoryLook(EMPTY_CATEGORY_DESIGNS, "Camera", LOOK);
  const loadOf = (values) => async (key) => values[key] ?? null;

  it("are collected with the other saved profiles", async () => {
    const backup = await collectProfileBackup(loadOf({ [STORE_KEYS.categoryDesigns]: store }));
    expect(backup.categoryDesigns).toEqual(store);
  });

  it("do not stop a backup when they cannot be read: they are left out, and the backup says so", async () => {
    const load = loadOf({ [STORE_KEYS.categoryDesigns]: { version: 99, looks: {} } });
    const { backup, looksLeftOut } = await collectProfileBackupWithNotes(load);
    expect(looksLeftOut).toBe(true);
    expect(backup).not.toHaveProperty("categoryDesigns");
    expect((await collectProfileBackupWithNotes(loadOf({}))).looksLeftOut).toBe(false);
  });

  it("are checked before a restore", () => {
    expect(profileBackupErrors({ categoryDesigns: store })).toEqual([]);
    expect(profileBackupErrors({ categoryDesigns: { version: 9 } })).toEqual(["Invalid saved category looks."]);
  });

  it("are restored by the app, which holds them, and not written behind its back", async () => {
    const saved = [];
    await applyProfileBackup({ categoryDesigns: store }, "replace", {
      load: async () => null,
      loadChecked: async () => ({ ok: true, value: null }),
      save: async (key) => {
        saved.push(key);
        return { ok: true };
      },
    });
    expect(saved).not.toContain(STORE_KEYS.categoryDesigns);
  });
});
