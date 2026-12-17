import { describe, it, expect } from "vitest";
import "./helpers/nodeRequire.js";
import guards from "../electron/updateGuards.cjs";

describe("updateGuards", () => {
  it("parses and compares SemVer versions accurately", () => {
    expect(guards.compareSemver("0.2.0", "0.1.0")).toBe(1);
    expect(guards.compareSemver("1.0.0", "1.0.0")).toBe(0);
    expect(guards.compareSemver("0.1.0", "0.2.0")).toBe(-1);
    expect(guards.compareSemver("1.0.0-beta.1", "1.0.0")).toBe(-1);
    expect(guards.compareSemver("v1.2.3", "1.2.3")).toBe(0);
  });

  it("blocks downgrades and prereleases on the stable channel", () => {
    expect(guards.evaluateCandidateVersion("0.2.0", "0.1.0")).toEqual({
      ok: true,
      reason: "newer",
      version: "0.2.0",
    });
    expect(guards.evaluateCandidateVersion("0.1.0", "0.1.0").reason).toBe("up-to-date");
    expect(guards.evaluateCandidateVersion("0.0.9", "0.1.0").reason).toBe("downgrade-blocked");
    expect(guards.evaluateCandidateVersion("0.2.0-beta.1", "0.1.0").reason).toBe("prerelease-blocked");
    expect(guards.evaluateCandidateVersion("0.2.0-beta.1", "0.1.0", { allowPrerelease: true }).ok).toBe(true);
  });

  it("sanitizes HTML release notes into safe plain text", () => {
    const html = "<h3>What&apos;s New</h3><ul><li>Faster QR &amp; labels</li></ul><script>alert(1)</script>";
    const clean = guards.sanitizeReleaseNotes(html);
    expect(clean).not.toContain("<");
    expect(clean).not.toContain(">");
    expect(clean).toContain("What's New");
    expect(clean).toContain("Faster QR & labels");

    const arrayNotes = guards.sanitizeReleaseNotes([
      { version: "0.2.0", note: "<p>Fixed backup bug</p>" },
      { version: "0.1.1", note: "<p>Minor polish</p>" },
    ]);
    expect(arrayNotes).toContain("v0.2.0\nFixed backup bug");
    expect(arrayNotes).toContain("v0.1.1\nMinor polish");
  });

  it("decodes entities once and never turns encoded markup back into tags", () => {
    // Double-encoded text stays text: "&amp;lt;" is the characters "&lt;", not "<".
    expect(guards.sanitizeReleaseNotes("&amp;lt;b&amp;gt;bold&amp;lt;/b&amp;gt;")).toBe("&lt;b&gt;bold&lt;/b&gt;");
    // An encoded tag is removed, not shown as markup.
    const encoded = guards.sanitizeReleaseNotes("Notes &lt;img src=x onerror=alert(1)&gt; end");
    expect(encoded).not.toMatch(/[<>]/);
    expect(encoded).not.toContain("onerror");
    expect(encoded).toContain("Notes");
    expect(encoded).toContain("end");
  });

  it("validates update preferences strictly", () => {
    expect(guards.validateUpdatePreferences({ checkOnStartup: false, autoDownload: true, channel: "stable" })).toEqual({
      ok: true,
      value: { checkOnStartup: false, autoDownload: true, channel: "stable" },
    });
    expect(guards.validateUpdatePreferences({ channel: "nightly" }).ok).toBe(false);
    expect(guards.validateUpdatePreferences({ checkOnStartup: "yes" }).ok).toBe(false);
  });

  it("blocks update installation during active print, backup, or unsaved changes", () => {
    expect(guards.validateInstallRequest({ isPrinting: false, isBackupBusy: false, hasUnsavedChanges: false }).ok).toBe(
      true
    );
    const blocked = guards.validateInstallRequest({
      isPrinting: true,
      isBackupBusy: true,
      hasUnsavedChanges: true,
      saveStatus: "error",
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.blockers.length).toBe(4);
  });

  it("keeps packaged builds disabled and isolates test feeds", () => {
    expect(guards.resolveUpdateFeedConfig({ isPackaged: false, env: {}, channel: "stable" }).mode).toBe("disabled");
    expect(guards.resolveUpdateFeedConfig({ isPackaged: true, env: {}, channel: "stable" }).mode).toBe("disabled");
    for (const channel of ["stable", "test"]) {
      expect(
        guards.resolveUpdateFeedConfig({
          isPackaged: true,
          env: { BABIN_UPDATE_TEST_FEED: "https://example.invalid/updates", BABIN_UPDATE_APPROVED: "true" },
          channel,
        }).mode
      ).toBe("disabled");
    }
    expect(guards.resolveUpdateFeedConfig({ isPackaged: true, env: {}, channel: "test" }).mode).toBe("disabled");
    expect(
      guards.resolveUpdateFeedConfig({
        isPackaged: false,
        env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:8123/updates/" },
        channel: "test",
      })
    ).toEqual({
      mode: "generic",
      provider: "generic",
      url: "http://127.0.0.1:8123/updates",
      channel: "test",
    });
    expect(
      guards.resolveUpdateFeedConfig({
        isPackaged: false,
        env: { BABIN_UPDATE_TEST_FEED: "http://example.com/insecure" },
        channel: "test",
      }).mode
    ).toBe("disabled");
  });

  it("classifies offline, verification, and feed errors", () => {
    expect(guards.classifyUpdateError(new Error("net::ERR_INTERNET_DISCONNECTED"), { isOnline: false }).code).toBe(
      "offline"
    );
    expect(guards.classifyUpdateError(new Error("sha512 checksum mismatch")).code).toBe("verification-failed");
    expect(guards.classifyUpdateError(new Error("404 Not Found")).code).toBe("feed-unavailable");
  });
});
