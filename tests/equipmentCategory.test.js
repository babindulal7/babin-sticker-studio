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
