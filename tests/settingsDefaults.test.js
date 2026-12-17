// The two reset buttons in App Settings. Each resets its own group and nothing else.
import { describe, it, expect } from "vitest";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";
import { PRINT_DEFAULT_KEYS, STICKER_DEFAULT_KEYS, resetSettings } from "../src/utils/settingsDefaults.js";

// Every setting changed from its default, so a reset that reaches too far shows up.
const CHANGED = {
  ...DEFAULT_SETTINGS,
  brand: "Other Rentals",
  phone: "1",
  website: "example.test",
  propertyText: "PROPERTY OF OTHER",
  customLogo: "data:image/png;base64,AAAA",
  defaultTheme: "dark",
  defaultCodeType: "barcode",
  logoPlacement: "hidden",
  fontScale: "large",
  codeOnSmallLabels: true,
  showPhone: false,
  showCategoryBadge: false,
  showIfFound: false,
  showCutMarks: true,
  paperSize: "Roll",
  cutterBleedMm: 1.5,
  cutterGapMm: 4,
  qrBaseUrl: "https://example.test",
  qrResolverStatus: "verified",
};

const changedKeys = (before, after) => Object.keys(before).filter((key) => before[key] !== after[key]);

describe("resetSettings", () => {
  it("resets the sticker look and leaves everything else, including paper and cutter values", () => {
    const after = resetSettings(CHANGED, STICKER_DEFAULT_KEYS);
    expect(changedKeys(CHANGED, after).sort()).toEqual([...STICKER_DEFAULT_KEYS].sort());
    for (const key of STICKER_DEFAULT_KEYS) expect(after[key], key).toBe(DEFAULT_SETTINGS[key]);
  });

  it("resets paper and cutter values and leaves everything else, including the sticker look", () => {
    const after = resetSettings(CHANGED, PRINT_DEFAULT_KEYS);
    expect(changedKeys(CHANGED, after).sort()).toEqual([...PRINT_DEFAULT_KEYS].sort());
    for (const key of PRINT_DEFAULT_KEYS) expect(after[key], key).toBe(DEFAULT_SETTINGS[key]);
  });

  it("does not change the settings object it is given", () => {
    const before = { ...CHANGED };
    resetSettings(before, PRINT_DEFAULT_KEYS);
    expect(before).toEqual(CHANGED);
  });

  it("keeps settings this version does not know", () => {
    expect(resetSettings({ ...CHANGED, density: "floor" }, STICKER_DEFAULT_KEYS).density).toBe("floor");
  });

  it("never lists business details, the uploaded logo or the QR link, and the groups do not overlap", () => {
    const all = [...STICKER_DEFAULT_KEYS, ...PRINT_DEFAULT_KEYS];
    expect(new Set(all).size).toBe(all.length);
    for (const key of ["brand", "phone", "website", "propertyText", "customLogo"]) expect(all).not.toContain(key);
    expect(all.filter((key) => key.startsWith("qr"))).toEqual([]);
    for (const key of all) expect(DEFAULT_SETTINGS, key).toHaveProperty(key);
  });
});
