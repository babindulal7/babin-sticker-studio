import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SoftwareUpdatePanel } from "../src/components/common/SoftwareUpdatePanel.jsx";

describe("SoftwareUpdatePanel", () => {
  it("renders browser fallback cleanly when outside Electron", () => {
    const html = renderToStaticMarkup(
      <SoftwareUpdatePanel
        appVersion="0.1.0"
        updater={{
          isDesktop: false,
          state: { currentVersion: "0.1.0", status: "browser", platform: "Win32", arch: "x64" },
          installBlockers: [],
        }}
      />
    );
    expect(html).toContain("Installed version: v0.1.0");
    expect(html).toContain("Running in browser mode");
  });

  it("names the browser's platform without a placeholder architecture", () => {
    const html = renderToStaticMarkup(
      <SoftwareUpdatePanel
        appVersion="0.1.0"
        updater={{
          isDesktop: false,
          state: { currentVersion: "0.1.0", status: "browser", platform: "Win32", arch: "unknown" },
          installBlockers: [],
        }}
      />
    );
    expect(html).toContain("Windows");
    expect(html).not.toContain("(unknown)");
  });

  it("renders available update, safe plain-text release notes, and download action", () => {
    const html = renderToStaticMarkup(
      <SoftwareUpdatePanel
        appVersion="0.1.0"
        updater={{
          isDesktop: true,
          installBlockers: [],
          state: {
            currentVersion: "0.1.0",
            platform: "win32",
            arch: "x64",
            status: "available",
            availableVersion: "0.2.0",
            releaseNotes: "v0.2.0\nSafe plain text notes <not-html>",
            preferences: { checkOnStartup: true, autoDownload: false, channel: "stable" },
          },
        }}
      />
    );
    expect(html).toContain("Version 0.2.0 available");
    expect(html).toContain("Safe plain text notes &lt;not-html&gt;");
    expect(html).toContain("Download Update");
  });

  it("renders download progress bar and disables install when safety blockers are active", () => {
    const downloadingHtml = renderToStaticMarkup(
      <SoftwareUpdatePanel
        appVersion="0.1.0"
        updater={{
          isDesktop: true,
          installBlockers: [],
          state: {
            currentVersion: "0.1.0",
            platform: "win32",
            arch: "x64",
            status: "downloading",
            availableVersion: "0.2.0",
            progress: { percent: 42, transferred: 42 * 1024 * 1024, total: 100 * 1024 * 1024 },
            preferences: { checkOnStartup: true, autoDownload: false, channel: "stable" },
          },
        }}
      />
    );
    expect(downloadingHtml).toContain('role="progressbar"');
    expect(downloadingHtml).toContain('aria-valuenow="42"');
    expect(downloadingHtml).toContain("Downloading 42%");
    // The track must use a theme token that exists in both themes; surface-muted was never defined, so it always
    // rendered the light grey fallback, even in dark mode.
    expect(downloadingHtml).toContain("background:var(--surface-2)");
    expect(downloadingHtml).not.toContain("surface-muted");

    const blockedHtml = renderToStaticMarkup(
      <SoftwareUpdatePanel
        appVersion="0.1.0"
        updater={{
          isDesktop: true,
          installBlockers: ["A print job or PDF export is currently active."],
          state: {
            currentVersion: "0.1.0",
            platform: "darwin",
            arch: "arm64",
            status: "downloaded",
            availableVersion: "0.2.0",
            preferences: { checkOnStartup: true, autoDownload: false, channel: "stable" },
          },
        }}
      />
    );
    expect(blockedHtml).toContain("Finish active work before restarting");
    expect(blockedHtml).toContain("Backup &amp; Restart to Install");
    expect(blockedHtml).toMatch(/<button[^>]*disabled=""[^>]*>.*?Backup &amp; Restart to Install/s);
  });
});
