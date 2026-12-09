import { describe, it, expect } from "vitest";
import { STICKER_LOGO } from "../src/config/stickerLogo.js";

// The logo is embedded in every printed label. It must stay vector (sharp when
// enlarged) and small: the PNG it replaced cost 51,338 characters per label.
describe("built-in sticker logo", () => {
  it("is an SVG data URI, not a PNG", () => {
    expect(STICKER_LOGO).toMatch(/^data:image\/svg\+xml[;,]/);
  });

  it("decodes to an SVG with the logo's 600x393 artboard", () => {
    const svg = decodeURIComponent(STICKER_LOGO.slice(STICKER_LOGO.indexOf(",") + 1));
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg).toContain('viewBox="0 0 600 393"');
  });

  it("stays under the per-label size budget", () => {
    expect(STICKER_LOGO.length).toBeLessThan(25000);
  });
});
