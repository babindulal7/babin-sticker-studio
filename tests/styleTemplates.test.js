import { describe, it, expect } from "vitest";
import {
  STYLE_TEMPLATES_SCHEMA,
  MAX_STYLE_VERSIONS,
  readStyleLibrary,
  newStyleId,
  createStyle,
  saveStyleDraft,
  publishStyleVersion,
  archiveStyle,
  restoreStyle,
  duplicateStyle,
  currentStyleVersion,
  latestStyleVersion,
  usableStyles,
  styleRefOf,
  validStyleRef,
  designMatchesStyle,
  mergeStyleLibraries,
} from "../src/utils/styleTemplates.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { collectProfileBackup, applyProfileBackup, profileBackupErrors } from "../src/utils/profileBackup.js";
import { STORE_KEYS } from "../src/config/tokens.js";

const t0 = new Date("2026-12-15T09:00:00Z");
const later = (min) => new Date(t0.getTime() + min * 60000);
const yellowQr = {
  sizes: ["t2x"],
  options: { theme: "warning", codeType: "qr", logoPlacement: "left", fontScale: "standard" },
};
const blackBar = {
  sizes: ["t3", "t4"],
  options: { theme: "dark", codeType: "barcode", logoPlacement: "header", fontScale: "large" },
};

function oneStyle() {
  return createStyle(null, { id: "style-case", name: "Case label", design: yellowQr, now: t0 });
}

describe("saved label styles", () => {
  it("starts empty and rejects damaged or unknown data", () => {
    expect(readStyleLibrary(null)).toEqual({ schema: STYLE_TEMPLATES_SCHEMA, styles: [] });
    expect(() => readStyleLibrary({ schema: "other", styles: [] })).toThrow();
    const lib = oneStyle();
    const broken = structuredClone(lib);
    broken.styles[0].versions[0].version = 2;
    expect(() => readStyleLibrary(broken)).toThrow();
    const pointsAtDraft = structuredClone(lib);
    pointsAtDraft.styles[0].current = 1;
    expect(() => readStyleLibrary(pointsAtDraft)).toThrow();
  });

  it("makes new ids in the expected form", () => {
    expect(newStyleId(() => "abc-123")).toBe("style-abc-123");
  });

  it("saves a new style as a draft with no item identity in it", () => {
    const lib = createStyle(null, {
      id: "style-a",
      name: "Lens tag",
      design: {
        sizes: ["t2m"],
        options: { ...yellowQr.options, sku: "CAM-1", qrConfig: { mode: "custom-url", customUrl: "https://x.test" } },
      },
      now: t0,
    });
    const style = lib.styles[0];
    expect(style.current).toBe(null);
    expect(style.versions).toHaveLength(1);
    expect(style.versions[0].publishedAt).toBe(null);
    expect(style.versions[0].design.options).not.toHaveProperty("sku");
    expect(style.versions[0].design.options.qrConfig.customUrl).toBe("");
    expect(currentStyleVersion(style)).toBe(null);
    expect(usableStyles(lib)).toEqual([]);
  });

  it("refuses unknown sizes, repeated names and bad names", () => {
    expect(() => createStyle(null, { id: "style-a", name: "A", design: { sizes: ["nope"], options: {} } })).toThrow(
      /approved label sizes/
    );
    const lib = oneStyle();
    expect(() => createStyle(lib, { id: "style-b", name: "case LABEL", design: yellowQr })).toThrow(/already exists/);
    expect(() => createStyle(lib, { id: "style-b", name: " padded", design: yellowQr })).toThrow(/name/);
    expect(() => createStyle(lib, { id: "style-case", name: "Other", design: yellowQr })).toThrow(/taken/);
  });

  it("adds a version on every save and never changes an earlier one", () => {
    let lib = oneStyle();
    lib = publishStyleVersion(lib, { id: "style-case", version: 1, now: later(1) });
    const v1 = structuredClone(lib.styles[0].versions[0]);
    lib = saveStyleDraft(lib, { id: "style-case", design: blackBar, expectedVersion: 1, now: later(2) });
    const style = lib.styles[0];
    expect(style.versions).toHaveLength(2);
    expect(style.versions[0]).toEqual(v1);
    expect(style.current).toBe(1);
    expect(latestStyleVersion(style).version).toBe(2);
    expect(latestStyleVersion(style).publishedAt).toBe(null);
  });

  it("refuses a save from a window that has not seen the latest version", () => {
    let lib = oneStyle();
    lib = saveStyleDraft(lib, { id: "style-case", design: blackBar, expectedVersion: 1, now: later(1) });
    expect(() => saveStyleDraft(lib, { id: "style-case", design: yellowQr, expectedVersion: 1 })).toThrow(/changed/);
  });

  it("publishing moves the current version; earlier published versions stay published", () => {
    let lib = oneStyle();
    lib = publishStyleVersion(lib, { id: "style-case", version: 1, now: later(1) });
    lib = saveStyleDraft(lib, { id: "style-case", design: blackBar, expectedVersion: 1, now: later(2) });
    lib = publishStyleVersion(lib, { id: "style-case", version: 2, now: later(3) });
    let style = lib.styles[0];
    expect(style.current).toBe(2);
    expect(style.versions.map((v) => Boolean(v.publishedAt))).toEqual([true, true]);
    const firstPublished = style.versions[0].publishedAt;
    lib = publishStyleVersion(lib, { id: "style-case", version: 1, now: later(9) });
    style = lib.styles[0];
    expect(style.current).toBe(1);
    expect(style.versions[0].publishedAt).toBe(firstPublished);
    expect(usableStyles(lib).map((s) => s.id)).toEqual(["style-case"]);
  });

  it("archives and restores a style with all its versions", () => {
    let lib = publishStyleVersion(oneStyle(), { id: "style-case", version: 1, now: later(1) });
    lib = archiveStyle(lib, { id: "style-case", now: later(2) });
    expect(lib.styles[0].archivedAt).toBeTruthy();
    expect(usableStyles(lib)).toEqual([]);
    expect(() => saveStyleDraft(lib, { id: "style-case", design: blackBar, expectedVersion: 1 })).toThrow(/Restore/);
    expect(() => publishStyleVersion(lib, { id: "style-case", version: 1 })).toThrow(/Restore/);
    lib = restoreStyle(lib, { id: "style-case" });
    expect(lib.styles[0].archivedAt).toBe(null);
    expect(lib.styles[0].versions).toHaveLength(1);
    expect(usableStyles(lib)).toHaveLength(1);
  });

  it("duplicates any version into a new draft style", () => {
    let lib = oneStyle();
    lib = saveStyleDraft(lib, { id: "style-case", design: blackBar, expectedVersion: 1, now: later(1) });
    lib = duplicateStyle(lib, {
      id: "style-case",
      version: 1,
      newId: "style-copy",
      name: "Case label copy",
      now: later(2),
    });
    const copy = lib.styles.find((s) => s.id === "style-copy");
    expect(copy.versions).toHaveLength(1);
    expect(copy.current).toBe(null);
    expect(copy.versions[0].design).toEqual(lib.styles[0].versions[0].design);
  });

  it("keeps at most the version limit", () => {
    let lib = oneStyle();
    for (let n = 1; n < MAX_STYLE_VERSIONS; n++)
      lib = saveStyleDraft(lib, { id: "style-case", design: yellowQr, expectedVersion: n, now: later(n) });
    expect(lib.styles[0].versions).toHaveLength(MAX_STYLE_VERSIONS);
    expect(() =>
      saveStyleDraft(lib, { id: "style-case", design: yellowQr, expectedVersion: MAX_STYLE_VERSIONS })
    ).toThrow(/Duplicate/);
  });

  it("matches a design only when sizes and look are exactly the version's", () => {
    const lib = publishStyleVersion(oneStyle(), { id: "style-case", version: 1, now: later(1) });
    const version = currentStyleVersion(lib.styles[0]);
    expect(designMatchesStyle(structuredClone(yellowQr), version)).toBe(true);
    expect(designMatchesStyle({ ...yellowQr, options: { ...yellowQr.options, theme: "dark" } }, version)).toBe(false);
    expect(designMatchesStyle({ ...yellowQr, sizes: ["t2x", "t3"] }, version)).toBe(false);
    expect(
      designMatchesStyle(
        {
          ...yellowQr,
          options: { ...yellowQr.options, qrConfig: { mode: "custom-url", customUrl: "https://x.test" } },
        },
        version
      )
    ).toBe(false);
    expect(designMatchesStyle(yellowQr, null)).toBe(false);
  });

  it("checks style refs carried by queued labels", () => {
    const lib = publishStyleVersion(oneStyle(), { id: "style-case", version: 1, now: later(1) });
    const ref = styleRefOf(lib.styles[0], lib.styles[0].versions[0]);
    expect(ref).toEqual({ id: "style-case", version: 1, name: "Case label" });
    expect(validStyleRef(ref)).toBe(true);
    expect(validStyleRef({ ...ref, version: 0 })).toBe(false);
    expect(validStyleRef({ ...ref, id: "nope" })).toBe(false);
    expect(validStyleRef(null)).toBe(false);
  });
});

describe("restoring styles from a backup", () => {
  it("adds styles only the backup has, keeps the longer history and this computer's current version", () => {
    const base = publishStyleVersion(oneStyle(), { id: "style-case", version: 1, now: later(1) });
    const local = saveStyleDraft(base, { id: "style-case", design: blackBar, expectedVersion: 1, now: later(2) });
    let backup = saveStyleDraft(base, { id: "style-case", design: blackBar, expectedVersion: 1, now: later(2) });
    backup = publishStyleVersion(backup, { id: "style-case", version: 2, now: later(3) });
    backup = saveStyleDraft(backup, { id: "style-case", design: yellowQr, expectedVersion: 2, now: later(4) });
    backup = createStyle(backup, { id: "style-other", name: "Cable tag", design: blackBar, now: later(5) });
    const merged = mergeStyleLibraries(local, backup);
    const style = merged.styles.find((s) => s.id === "style-case");
    expect(style.versions).toHaveLength(3);
    expect(style.current).toBe(1);
    expect(style.versions[1].publishedAt).toBeTruthy();
    expect(merged.styles.map((s) => s.id)).toEqual(["style-case", "style-other"]);
  });

  it("changes nothing when the same style has different versions", () => {
    const local = saveStyleDraft(oneStyle(), { id: "style-case", design: blackBar, expectedVersion: 1, now: later(2) });
    const backup = saveStyleDraft(oneStyle(), {
      id: "style-case",
      design: yellowQr,
      expectedVersion: 1,
      now: later(2),
    });
    expect(() => mergeStyleLibraries(local, backup)).toThrow(/different versions/);
    const clash = createStyle(null, { id: "style-x", name: "Case label", design: blackBar, now: t0 });
    expect(() => mergeStyleLibraries(oneStyle(), clash)).toThrow(/both called/);
  });

  it("puts saved styles in a profile backup and joins them on restore", async () => {
    const lib = publishStyleVersion(oneStyle(), { id: "style-case", version: 1, now: later(1) });
    const data = { [STORE_KEYS.styleTemplates]: JSON.stringify(lib) };
    const read = (key) => (key in data ? JSON.parse(data[key]) : null);
    const mem = {
      load: async (key) => read(key),
      loadChecked: async (key) => ({ ok: true, value: read(key), error: null }),
      save: async (key, value) => {
        data[key] = JSON.stringify(value);
        return { ok: true };
      },
    };
    const backup = await collectProfileBackup(mem.load, mem.loadChecked);
    expect(backup.styleTemplates.styles).toHaveLength(1);
    expect(profileBackupErrors(backup)).toEqual([]);
    expect(profileBackupErrors({ ...backup, styleTemplates: { schema: "x" } })).toContain(
      "Invalid saved label styles."
    );

    delete data[STORE_KEYS.styleTemplates];
    const { written } = await applyProfileBackup({ styleTemplates: backup.styleTemplates }, "replace", mem);
    expect(written).toContain("label styles");
    expect(readStyleLibrary(read(STORE_KEYS.styleTemplates)).styles[0].current).toBe(1);
  });

  it("leaves styles out of a backup when none are saved", async () => {
    const backup = await collectProfileBackup(async () => null);
    expect(backup).not.toHaveProperty("styleTemplates");
  });
});

describe("jobs printed with a style", () => {
  const item = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };
  const now = new Date("2026-12-15T10:00:00Z");

  it("lists the style versions in the job manifest", () => {
    const ref = { id: "style-case", version: 2, name: "Case label" };
    const plan = planJob(
      [
        {
          item,
          templateId: "t2x",
          qty: 3,
          sequenceConfig: { enabled: true },
          options: { ...yellowQr.options, styleRef: ref },
        },
        {
          item: { ...item, id: "i2", sku: "LNS-1" },
          templateId: "t3",
          qty: 1,
          sequenceConfig: { enabled: false },
          options: { theme: "light", codeType: "qr" },
        },
      ],
      { now, items: [item] }
    );
    expect(plan.manifest.styles).toEqual([{ id: "style-case", version: 2, name: "Case label", labels: 3 }]);
  });

  it("has no style list when no label came from a style", () => {
    const plan = planJob(
      [
        {
          item,
          templateId: "t3",
          qty: 1,
          sequenceConfig: { enabled: false },
          options: { theme: "light", codeType: "qr" },
        },
      ],
      {
        now,
        items: [item],
      }
    );
    expect(plan.manifest).not.toHaveProperty("styles");
  });

  it("keeps the version a queued label was made with after the style moves on", () => {
    let lib = publishStyleVersion(oneStyle(), { id: "style-case", version: 1, now: later(1) });
    const v1 = currentStyleVersion(lib.styles[0]);
    const queued = {
      item,
      templateId: "t2x",
      qty: 1,
      sequenceConfig: { enabled: false },
      options: { ...v1.design.options, styleRef: styleRefOf(lib.styles[0], v1) },
    };
    const snapshot = structuredClone(queued);
    lib = saveStyleDraft(lib, { id: "style-case", design: blackBar, expectedVersion: 1, now: later(2) });
    lib = publishStyleVersion(lib, { id: "style-case", version: 2, now: later(3) });
    const reprint = planJob([snapshot], { now, items: [item] });
    expect(reprint.manifest.styles).toEqual([{ id: "style-case", version: 1, name: "Case label", labels: 1 }]);
    expect(reprint.pages[0].items[0].entry.options.theme).toBe("warning");
    expect(lib.styles[0].versions[0].design.options.theme).toBe("warning");
  });
});
