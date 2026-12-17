import React from "react";
import { RefreshCw, Download, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "./Button.jsx";
import { InlineAlert } from "./InlineAlert.jsx";
import { Select } from "./Input.jsx";
import { StatusChip } from "./StatusChip.jsx";

function formatBytesMb(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0.0 MB";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatPlatformLabel(platform, arch) {
  if (platform === "win32") return `Windows (${arch || "x64"})`;
  if (platform === "darwin") return `macOS (${arch || "arm64"})`;
  // A browser reports its own platform name ("Win32", "MacIntel") and no architecture: show the name alone.
  if (/^win/i.test(platform || "")) return "Windows";
  if (/^mac/i.test(platform || "")) return "macOS";
  const name = platform || "Desktop";
  return arch && arch !== "unknown" ? `${name} (${arch})` : name;
}

function statusChipInfo(status) {
  switch (status) {
    case "checking":
      return { tone: "neutral", label: "Checking…" };
    case "available":
      return { tone: "amber", label: "Update available" };
    case "downloading":
      return { tone: "amber", label: "Downloading…" };
    case "downloaded":
      return { tone: "green", label: "Ready to install" };
    case "up-to-date":
      return { tone: "green", label: "Up to date" };
    case "error":
      return { tone: "red", label: "Update error" };
    case "disabled":
      return { tone: "neutral", label: "Disabled in dev" };
    case "browser":
      return { tone: "neutral", label: "Desktop app only" };
    default:
      return { tone: "neutral", label: "Idle" };
  }
}

export function SoftwareUpdatePanel({ updater, appVersion }) {
  const state = updater?.state || {};
  const isDesktop = Boolean(updater?.isDesktop);
  const status = state.status || (isDesktop ? "idle" : "browser");
  const chip = statusChipInfo(status);
  const prefs = state.preferences || { checkOnStartup: true, autoDownload: false, channel: "stable" };
  const blockers = updater?.installBlockers || [];
  const errorText = updater?.localError || state.error;
  const percent = Math.round(Number(state.progress?.percent || 0));

  return (
    <div className="dsg-stack" data-testid="software-update-panel">
      <fieldset className="ui-card dsg-set">
        <legend className="dsg-set-legend">Software Update</legend>
        <div className="dsg-stack">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>Installed version: v{state.currentVersion || appVersion}</div>
              <div className="ui-field-hint">
                {formatPlatformLabel(state.platform, state.arch)} • Source: GitHub Releases
                {state.lastCheckedAt ? ` • Last checked ${new Date(state.lastCheckedAt).toLocaleString()}` : ""}
              </div>
            </div>
            <StatusChip tone={chip.tone} role="status">
              {chip.label}
            </StatusChip>
          </div>

          {!isDesktop && (
            <InlineAlert tone="info" title="Running in browser mode">
              <span>
                In-app updates are available in the installed Windows x64 and macOS ARM64 desktop applications.
              </span>
            </InlineAlert>
          )}

          {state.recoveredFromBackup && (
            <InlineAlert tone="warn" title="Local data recovered from pre-update backup">
              <span>
                Sticker Studio restored your saved items, queue, and settings from safety backup{" "}
                <code>{state.recoveredFromBackup}</code>.
              </span>
            </InlineAlert>
          )}

          {errorText && (
            <InlineAlert tone="error" title="Update check or download issue">
              <span>{errorText}</span>
            </InlineAlert>
          )}

          {state.availableVersion && (
            <div className="ui-card" style={{ padding: 12 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <strong>Version {state.availableVersion} available</strong>
                {state.releaseDate && (
                  <span className="ui-field-hint">Released {new Date(state.releaseDate).toLocaleDateString()}</span>
                )}
              </div>
              {state.releaseNotes ? (
                <pre
                  data-testid="update-release-notes"
                  style={{
                    marginTop: 8,
                    marginBottom: 0,
                    whiteSpace: "pre-wrap",
                    fontFamily: "inherit",
                    fontSize: "0.875rem",
                    lineHeight: 1.45,
                  }}
                >
                  {state.releaseNotes}
                </pre>
              ) : (
                <p className="ui-field-hint" style={{ marginTop: 6, marginBottom: 0 }}>
                  No release notes provided for this version.
                </p>
              )}
            </div>
          )}

          {status === "downloading" && state.progress && (
            <div className="dsg-stack" style={{ gap: 6 }}>
              <div
                role="progressbar"
                aria-label="Update download progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                style={{
                  width: "100%",
                  height: 8,
                  borderRadius: 999,
                  background: "var(--surface-muted, #e4e4e7)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${percent}%`,
                    height: "100%",
                    background: "var(--accent, #2563eb)",
                    transition: "width 150ms ease",
                  }}
                />
              </div>
              <div className="ui-field-hint">
                Downloading {percent}% ({formatBytesMb(state.progress.transferred)} /{" "}
                {formatBytesMb(state.progress.total)})
              </div>
            </div>
          )}

          {status === "downloaded" && blockers.length > 0 && (
            <InlineAlert tone="warn" title="Finish active work before restarting">
              <span>{blockers.join(" ")}</span>
            </InlineAlert>
          )}

          {isDesktop && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button
                variant="secondary"
                icon={RefreshCw}
                disabled={status === "checking" || status === "downloading" || updater?.busyAction === "check"}
                onClick={() => updater?.checkForUpdates?.()}
              >
                {status === "error" && state.retryable !== false ? "Retry Check" : "Check for Updates"}
              </Button>

              {status === "available" && (
                <Button
                  variant="primary"
                  icon={Download}
                  disabled={updater?.busyAction === "download"}
                  onClick={() => updater?.downloadUpdate?.()}
                >
                  Download Update
                </Button>
              )}

              {status === "downloaded" && (
                <Button
                  variant="primary"
                  icon={RotateCcw}
                  disabled={blockers.length > 0 || updater?.busyAction === "install"}
                  onClick={() => updater?.installUpdate?.()}
                >
                  Backup & Restart to Install
                </Button>
              )}
            </div>
          )}

          <p className="ui-help">
            Export a backup before installing a desktop release. Do not install test-only packages or unverified
            downloads.
          </p>

          <div className="ui-field-hint" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <ShieldCheck size={14} aria-hidden="true" />
            <span>
              A verified pre-update backup of your equipment, serials, designs, history, and calibration is created
              automatically before restarting.
            </span>
          </div>
        </div>
      </fieldset>

      {isDesktop && (
        <fieldset className="ui-card dsg-set">
          <legend className="dsg-set-legend">Update Preferences</legend>
          <div className="dsg-stack">
            <label className="ui-check">
              <input
                type="checkbox"
                checked={Boolean(prefs.checkOnStartup)}
                onChange={(e) => updater?.setPreferences?.({ checkOnStartup: e.target.checked })}
              />
              <span>Check for updates automatically on startup</span>
            </label>

            <label className="ui-check">
              <input
                type="checkbox"
                checked={Boolean(prefs.autoDownload)}
                onChange={(e) => updater?.setPreferences?.({ autoDownload: e.target.checked })}
              />
              <span>Download approved updates in the background (still requires your click to install)</span>
            </label>

            <Select
              label="Release channel"
              value={prefs.channel || "stable"}
              onChange={(val) => updater?.setPreferences?.({ channel: val })}
              options={[
                { value: "stable", label: "Stable releases (recommended)" },
                { value: "test", label: "Test feed (requires test feed config)" },
              ]}
            />
          </div>
        </fieldset>
      )}
    </div>
  );
}

export default SoftwareUpdatePanel;
