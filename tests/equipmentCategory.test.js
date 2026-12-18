// A monitor is a Monitor, not Wireless (DS-03). "wireless" is not a cable, so it is not sized as one.
import { describe, it, expect } from "vitest";
import { getEquipmentType, suggestTemplate } from "../src/config/tokens.js";

describe("category of monitors and wireless gear (DS-03)", () => {
  it("names a monitor Monitor, from its name or its category", () => {
    expect(getEquipmentType("", "SmallHD 702 Monitor")).toBe("Monitor");
    expect(getEquipmentType("Monitor", "SmallHD 702")).toBe("Monitor");
    expect(getEquipmentType("", "Atomos Ninja V+")).toBe("Monitor");
  });

  it("keeps wireless video gear as Wireless", () => {
    expect(getEquipmentType("Wireless Video", "Teradek Bolt")).toBe("Wireless");
    expect(getEquipmentType("", "Wireless video transmitter")).toBe("Wireless");
  });

  it("does not size a wireless item or a monitor as a cable", () => {
    expect(suggestTemplate("", "Wireless Monitor")).not.toBe("tc");
    expect(suggestTemplate("Monitor", "SmallHD 702")).toBe("t3");
  });

  it("still sizes a real cable as a cable", () => {
    expect(suggestTemplate("Cables & Connectivity", "HDMI cable 3m")).toBe("tc");
    expect(suggestTemplate("", "Wire harness")).toBe("tc");
  });
});

// A cable keyword inside another word is not a cable: "cord" in "recorder" and "cordura", "patch" in "dispatch".
// A bare "extension" is a cable unless it names an accessory: "Extension arm 8in", "Extension tube", "Extension ring".
describe("cable keywords match whole words only", () => {
  it.each([
    ["Audio", "Zoom H6 Recorder", "t2"],
    ["Grip", "Extension arm 8in", "t4"],
    ["Accessories", "Extension tube", "t1"],
    ["Accessories", "Extension ring", "t1"],
    ["Case", "Cordura bag", "t1"],
    ["Case", "Dispatch case", "t1"],
  ])("sizes %s / %s as %s, not as a cable", (category, name, template) => {
    expect(suggestTemplate(category, name)).toBe(template);
  });

  it.each([
    "HDMI cable 3m",
    "Wire harness",
    "XLR",
    "BNC",
    "SDI",
    "D-tap",
    "USB-C",
    "powercon",
    "patch lead",
    "patchcord 1m",
    "extension cable",
    "extension cord 10m",
  ])("still sizes %s as a cable", (name) => {
    expect(suggestTemplate("", name)).toBe("tc");
  });
});

// A bare "extension" is a cable: USB, Ethernet, reel and power extensions stay flagged. The accessory words that
// follow "extension" in the pattern's lookahead are not cables, singular or plural.
describe("bare extension is a cable", () => {
  it.each([
    ["Accessories", "USB extension"],
    ["Accessories", "Ethernet extension"],
    ["Accessories", "Extension reel 50m"],
    ["Battery / Power", "Power extension 5m"],
  ])("sizes %s / %s as a cable", (category, name) => {
    expect(suggestTemplate(category, name)).toBe("tc");
  });

  it.each([
    "Extension pole",
    "Extension rod",
    "Extension bar",
    "Extension head",
    "Extension mount",
    "Extension clamp",
    "Extension arms",
  ])("does not size %s as a cable", (name) => {
    expect(suggestTemplate("Accessories", name)).not.toBe("tc");
  });
});

describe("extension names that are accessories, not cables", () => {
  it.each([
    ["Arm extension"],
    ["Pole extension"],
    ["Extension barrel 2in"],
    ["Extension bellows"],
    ["Extension set"],
    ["Extension-tube"],
    ["Extension 25mm tube"],
  ])("does not size %s as a cable", (name) => {
    expect(suggestTemplate("Accessories", name)).not.toBe("tc");
  });
});
