import React, { useEffect, useRef, useState } from "react";
import { version as appVersion } from "../../../package.json";
import { Upload, RotateCcw, Download, FileUp, Undo2, User, Printer, HardDrive, Copy, CheckCircle2 } from "lucide-react";
import { DEFAULT_SETTINGS, STICKER_COLOURS } from "../../config/tokens.js";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { exportBackupJson } from "../../utils/exportUtils.js";
import {
  validateBackupPayload,
  createPreRestoreSnapshot,
  getPreRestoreSnapshot,
  canSafelyRestore,
} from "../../utils/backupUtils.js";
import { MAX_CUT_BLEED_MM, MAX_CUT_GAP_MM } from "../../utils/cutterUtils.js";
import { collectJobHistoryBackup, collectProfileBackup, collectPlacementBackup } from "../../utils/profileBackup.js";
import { CalibrationPanel } from "../calibration/CalibrationPanel.jsx";
import { CutterCalibration } from "../calibration/CutterCalibration.jsx";
import { ConfirmDialog, Modal } from "./Modal.jsx";
import { Button } from "./Button.jsx";
import { Input, Select } from "./Input.jsx";
import { InlineAlert } from "./InlineAlert.jsx";
import { StatusChip } from "./StatusChip.jsx";

const SETTINGS_TABS = [
  { id: "brand", label: "Brand", icon: User },
  { id: "printing", label: "Printing", icon: Printer },
  { id: "backup", label: "Backup", icon: HardDrive },
];

// One clearly named group of settings: a card with a legend, shared by every tab.
function SettingsSection({ title, children }) {
  return (
    <fieldset className="ui-card dsg-set">
      <legend className="dsg-set-legend">{title}</legend>
      <div className="dsg-stack">{children}</div>
    </fieldset>
  );
}

// A checkbox with its whole row (44 px) as the hit area.
function CheckRow({ checked, onChange, children }) {
  return (
    <label className="ui-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

// A number setting: the field keeps what was typed. Only a number inside the range is saved; anything else shows
// an inline message and leaves the saved value alone.
function NumberSetting({ label, value, min, max, step, onCommit }) {
  const [draft, setDraft] = useState(String(value));

  // A change from outside (a restored backup) replaces the draft, but a draft that already means the same number
  // ("1." on the way to "1.5") is left alone.
  useEffect(() => {
    setDraft((current) => (current.trim() !== "" && Number(current) === value ? current : String(value)));
  }, [value]);

  const trimmed = draft.trim();
  const parsed = Number(trimmed);
  const valid = trimmed !== "" && Number.isFinite(parsed) && parsed >= min && parsed <= max;
  let error = null;
  if (trimmed === "") error = "Enter a number.";
  else if (!valid) error = `Enter a number from ${min} to ${max}.`;

  return (
    <Input
      type="number"
      label={label}
      value={draft}
      min={min}
      max={max}
      step={step}
      error={error}
      onChange={(text) => {
        setDraft(text);
        const next = Number(text.trim());
        if (text.trim() !== "" && Number.isFinite(next) && next >= min && next <= max) onCommit(next);
      }}
    />
  );
}

/**
 * App & sticker settings: three tabs (Brand, Printing, Backup). Calibration sits at the end of Printing.
 * Settings save as they change.
 * Props are unchanged from the earlier modal; errors are shown inline and success is a toast.
 */
export function SettingsModal({
  isOpen,
  onClose,
  showToast,
  settings,
  onSaveSettings,
  allItems = [],
  allQueue = [],
  onRestoreBackup,
  isPhone = false,
}) {
  const fileInputRef = useRef(null);
  const backupInputRef = useRef(null);
  const tabRefs = useRef([]);
  const colourRefs = useRef([]);

  const [restoreCandidate, setRestoreCandidate] = useState(null);
  const [snapshotError, setSnapshotError] = useState(null);
  const [snapshotWarning, setSnapshotWarning] = useState(null);
  const [backupError, setBackupError] = useState(null);
  const [settingsTab, setSettingsTab] = useState("brand");
  const [snapshotTimestamp, setSnapshotTimestamp] = useState(null);
  const [hasSafetyBackupDownloaded, setHasSafetyBackupDownloaded] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  // Replace needs the user to acknowledge that the safety snapshot is not a backup file.
  const [replaceAcknowledged, setReplaceAcknowledged] = useState(false);
  const closeReplaceConfirm = () => {
    setReplaceOpen(false);
    setReplaceAcknowledged(false);
  };
  const [rollbackSnapshot, setRollbackSnapshot] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    getPreRestoreSnapshot().then((s) => {
      if (!cancelled) setSnapshotTimestamp(s?.snapshotTimestamp || null);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const currentSettings = { ...DEFAULT_SETTINGS, ...settings };

  const handleChange = (key, value) => {
    onSaveSettings({ ...currentSettings, [key]: value });
    setShowSaved(true);
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      handleChange("customLogo", event.target?.result);
    };
    reader.readAsDataURL(file);
  };

  // Resolves to true only when the backup file was actually downloaded. Callers that need a real copy use this.
  const handleBackupExport = async () => {
    setBackupError(null);
    let profiles;
    try {
      profiles = await collectProfileBackup();
    } catch (_) {
      setBackupError("The backup was not made: the saved stock profiles and calibration could not be read.");
      return false;
    }
    let jobHistory;
    try {
      jobHistory = await collectJobHistoryBackup();
    } catch (_) {
      setBackupError("The backup was not made: the job history could not be read.");
      return false;
    }
    let placement;
    try {
      placement = await collectPlacementBackup();
    } catch (_) {
      setBackupError("The backup was not made: saved placement guides could not be read.");
      return false;
    }
    const backupPayload = {
      version: "1.0",
      timestamp: new Date().toISOString(),
      settings: currentSettings,
      items: allItems,
      queue: allQueue,
      ...profiles,
      ...jobHistory,
      ...placement,
    };
    let downloaded;
    try {
      downloaded =
        exportBackupJson(backupPayload, `babin-rentals-backup-${new Date().toISOString().slice(0, 10)}.json`) === true;
    } catch (_) {
      downloaded = false;
    }
    if (!downloaded) {
      setBackupError("The backup was not downloaded. Try again before replacing any data.");
      return false;
    }
    return true;
  };

  const handleBackupFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      setSnapshotError(null);
      try {
        const parsed = JSON.parse(event.target?.result);
        const validation = validateBackupPayload(parsed, file.size);
        if (!validation.isValid) {
          setRestoreCandidate({
            data: null,
            errors: validation.errors,
            summary: null,
          });
        } else {
          setRestoreCandidate({
            data: parsed,
            errors: [],
            summary: validation.summary,
          });
        }
      } catch (err) {
        setRestoreCandidate({
          data: null,
          errors: [`Failed to parse JSON file: ${err.message}`],
          summary: null,
        });
      }
      backupInputRef.current.value = "";
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async (mode) => {
    if (!restoreCandidate?.data) return;

    // 1. Save a safety snapshot before live data is changed. It holds the stock profiles and calibration too.
    // If they cannot be read, the snapshot counts as failed, so a Replace stays blocked.
    let profiles;
    try {
      profiles = await collectProfileBackup();
    } catch (_) {
      profiles = null;
    }
    const snapshotResult = profiles
      ? await createPreRestoreSnapshot({
          settings: currentSettings,
          items: allItems,
          queue: allQueue,
          profiles,
        })
      : {
          ok: false,
          error: "The saved stock profiles and calibration could not be read, so no safety copy was saved.",
        };

    if (snapshotResult.ok) {
      setSnapshotTimestamp(snapshotResult.timestamp);
      setSnapshotError(null);
      setSnapshotWarning(snapshotResult.warning || null);
    } else {
      // A Replace is blocked unless the snapshot was saved or the user has downloaded a safety backup.
      const safetyCheck = canSafelyRestore({ mode, snapshotResult });
      if (!safetyCheck.allowed && !hasSafetyBackupDownloaded) {
        setSnapshotError(safetyCheck.reason);
        return;
      }
    }

    // 2. Restore. The snapshot warning is not cleared here: it stays until the user dismisses it or a new snapshot replaces it.
    onRestoreBackup(restoreCandidate.data, mode);
    setRestoreCandidate(null);
    setSnapshotError(null);
    setHasSafetyBackupDownloaded(false);
  };

  const requestRollback = async () => {
    setBackupError(null);
    const snapshot = await getPreRestoreSnapshot();
    if (!snapshot) {
      setBackupError("No pre-restore snapshot found.");
      return;
    }
    setRollbackSnapshot(snapshot);
  };

  const confirmRollback = () => {
    const snapshot = rollbackSnapshot;
    setRollbackSnapshot(null);
    onRestoreBackup(snapshot, "replace");
    showToast?.("Rolled back to previous snapshot successfully.");
  };

  // Arrow, Home and End move between the tabs (APG tabs); the active tab is the only one in the tab order.
  const onTabKeyDown = (e, index) => {
    let next = null;
    // The list is a column on wide screens and a row on narrow ones, so both pairs of arrow keys move between tabs.
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % SETTINGS_TABS.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = (index - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = SETTINGS_TABS.length - 1;
    if (next === null) return;
    e.preventDefault();
    setSettingsTab(SETTINGS_TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  // The colour radio group has one tab stop: the chosen colour, or the first when none matches.
  const colourStop = Math.max(
    0,
    STICKER_COLOURS.findIndex((c) => c.id === currentSettings.defaultTheme)
  );

  const renderBrandTab = () => (
    <div className="dsg-stack">
      <SettingsSection title="Brand & contact">
        <Input
          label="Brand Name"
          value={currentSettings.brand}
          onChange={(v) => handleChange("brand", v)}
          placeholder="Babin Rentals"
          required
        />
        <Input
          label="Phone Number"
          value={currentSettings.phone}
          onChange={(v) => handleChange("phone", v)}
          placeholder="9712052571"
          type="tel"
        />
        <Input
          label="Website"
          value={currentSettings.website}
          onChange={(v) => handleChange("website", v)}
          placeholder="babinrentals.com"
        />
        <Input
          label="Property Text"
          value={currentSettings.propertyText}
          onChange={(v) => handleChange("propertyText", v)}
          placeholder="PROPERTY OF BABIN RENTALS"
        />
      </SettingsSection>

      <SettingsSection title="Logo">
        <div className="dsg-row">
          <input
            id="logo-upload"
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/svg+xml"
            aria-label="Logo image file"
            onChange={handleLogoUpload}
            hidden
          />
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()} leftIcon={<Upload size={16} />}>
            Upload Logo
          </Button>
          {currentSettings.customLogo && (
            <Button
              variant="secondary"
              onClick={() => handleChange("customLogo", null)}
              leftIcon={<RotateCcw size={16} />}
            >
              Remove
            </Button>
          )}
          <div className="dsg-logo-box">
            <img
              className="dsg-logo-img"
              src={currentSettings.customLogo || STICKER_LOGO}
              alt={`${currentSettings.brand} logo`}
              style={{
                filter: currentSettings.customLogo
                  ? "none"
                  : currentSettings.defaultTheme === "dark"
                    ? "invert(1)"
                    : "none",
                mixBlendMode: currentSettings.customLogo
                  ? "normal"
                  : currentSettings.defaultTheme === "dark"
                    ? "screen"
                    : "multiply",
              }}
            />
          </div>
        </div>
        <p className="ui-help">Use black artwork on a white or transparent background so it prints clearly.</p>
      </SettingsSection>

      <SettingsSection title="Sticker colours">
        <div role="radiogroup" aria-label="Default sticker colour" className="dsg-colour-grid">
          {STICKER_COLOURS.map((colour, index) => {
            const picked = currentSettings.defaultTheme === colour.id;
            return (
              <button
                key={colour.id}
                ref={(el) => {
                  colourRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={picked}
                tabIndex={index === colourStop ? 0 : -1}
                className="ui-choice dsg-colour-card"
                onClick={() => handleChange("defaultTheme", colour.id)}
                onKeyDown={(e) => {
                  const last = STICKER_COLOURS.length - 1;
                  let next = null;
                  if (e.key === "ArrowRight" || e.key === "ArrowDown") next = index === last ? 0 : index + 1;
                  else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = index === 0 ? last : index - 1;
                  if (next === null) return;
                  e.preventDefault();
                  handleChange("defaultTheme", STICKER_COLOURS[next].id);
                  colourRefs.current[next]?.focus();
                }}
              >
                <span className="dsg-swatch-chip" aria-hidden="true" style={{ background: colour.swatch }} />
                {colour.label}
              </button>
            );
          })}
        </div>
      </SettingsSection>
    </div>
  );

  const renderPrintingTab = () => (
    <div className="dsg-stack">
      <SettingsSection title="Default code & layout">
        <div className="dsg-grid2">
          <Select
            label="Default Code Type"
            name="default-code-type"
            value={currentSettings.defaultCodeType}
            onChange={(v) => handleChange("defaultCodeType", v)}
            options={[
              { value: "qr", label: "QR Code" },
              { value: "barcode", label: "Barcode" },
              { value: "none", label: "No Code" },
            ]}
          />
          <Select
            label="Logo Placement"
            id="settings-logo-placement"
            name="logo-placement"
            value={currentSettings.logoPlacement}
            onChange={(v) => handleChange("logoPlacement", v)}
            options={[
              { value: "left", label: "Left" },
              { value: "header", label: "Header" },
              { value: "hidden", label: "Hidden" },
            ]}
          />
          <Select
            label="Font Scale"
            id="settings-font-scale"
            name="font-scale"
            value={currentSettings.fontScale}
            onChange={(v) => handleChange("fontScale", v)}
            options={[
              { value: "compact", label: "Compact" },
              { value: "standard", label: "Standard" },
              { value: "large", label: "Large" },
            ]}
          />
        </div>
      </SettingsSection>

      <SettingsSection title="Paper & cutting">
        <div className="dsg-grid2">
          <Select
            label="Paper Size"
            name="paper-size"
            value={currentSettings.paperSize}
            onChange={(v) => handleChange("paperSize", v)}
            options={[
              { value: "A4", label: "A4" },
              { value: "A3", label: "A3 Sheet (297 × 420 mm; compatible printer required)" },
              { value: "Letter", label: "Letter" },
              { value: "Roll", label: "Roll" },
            ]}
          />
          <NumberSetting
            label="Cutter Bleed (mm)"
            value={Number(currentSettings.cutterBleedMm)}
            min={0}
            max={MAX_CUT_BLEED_MM}
            step={0.5}
            onCommit={(n) => handleChange("cutterBleedMm", n)}
          />
          <NumberSetting
            label="Cutter Gap (mm)"
            value={Number(currentSettings.cutterGapMm)}
            min={0}
            max={MAX_CUT_GAP_MM}
            step={0.5}
            onCommit={(n) => handleChange("cutterGapMm", n)}
          />
        </div>
        <p className="ui-help">
          Bleed: colour printed past each cut line, so a slightly off cut shows no white edge (0 to {MAX_CUT_BLEED_MM}{" "}
          mm). Gap: space between labels, never less than two bleeds. Used only on vinyl cutter sheets.
        </p>
      </SettingsSection>

      <SettingsSection title="Toggles">
        <CheckRow checked={currentSettings.showPhone} onChange={(v) => handleChange("showPhone", v)}>
          Show phone number on stickers
        </CheckRow>
        <CheckRow checked={currentSettings.showCategoryBadge} onChange={(v) => handleChange("showCategoryBadge", v)}>
          Show category badge
        </CheckRow>
        <CheckRow checked={currentSettings.showCutMarks} onChange={(v) => handleChange("showCutMarks", v)}>
          Show cut marks
        </CheckRow>
        <CheckRow checked={currentSettings.showIfFound} onChange={(v) => handleChange("showIfFound", v)}>
          Show &quot;If found&quot; on flight case labels
        </CheckRow>
        <CheckRow checked={currentSettings.codeOnSmallLabels} onChange={(v) => handleChange("codeOnSmallLabels", v)}>
          Codes on small labels (≤19mm)
        </CheckRow>
      </SettingsSection>

      <p className="ui-help">
        Measure a printed test sheet and a cut test once, and save the correction. Printing and cutting use it from then
        on. Nothing changes until you save, and each save keeps the previous version.
      </p>
      <SettingsSection title="Printer calibration">
        <CalibrationPanel settings={currentSettings} showToast={showToast} paperSize={currentSettings.paperSize} />
      </SettingsSection>
      <SettingsSection title="Cutter calibration">
        <CutterCalibration showToast={showToast} isPhone={isPhone} />
      </SettingsSection>
    </div>
  );

  const renderBackupTab = () => (
    <div className="dsg-stack">
      <SettingsSection title="Export backup">
        <p className="ui-help">
          Creates a complete backup including settings, items, print queue, stock profiles, printer/cutter calibration,
          job history, and placement guides.
        </p>
        <div className="dsg-row">
          <Button onClick={handleBackupExport} leftIcon={<Download size={16} />}>
            Export Backup
          </Button>
        </div>
        {backupError && (
          <InlineAlert tone="error" onDismiss={() => setBackupError(null)}>
            {backupError}
          </InlineAlert>
        )}
      </SettingsSection>

      <SettingsSection title="Software update">
        <p className="ui-help">Current application version: {appVersion}</p>
        <p className="ui-help">
          Automatic updates are not enabled. Export a backup before installing a reviewed desktop release. Do not
          install test-only packages or unverified downloads.
        </p>
      </SettingsSection>

      <SettingsSection title="Import backup">
        <p className="ui-help">
          Restore from a previously exported backup file. Replace mode overwrites all local data. Merge mode adds
          missing items.
        </p>
        <div className="dsg-row">
          <input
            id="backup-upload"
            ref={backupInputRef}
            type="file"
            accept=".json"
            aria-label="Backup file (.json)"
            onChange={handleBackupFileSelect}
            hidden
          />
          <Button variant="secondary" onClick={() => backupInputRef.current?.click()} leftIcon={<FileUp size={16} />}>
            Select File
          </Button>
        </div>

        {restoreCandidate?.errors?.length > 0 && (
          <InlineAlert tone="error" title="Invalid backup file" onDismiss={() => setRestoreCandidate(null)}>
            <ul className="dsg-plain-list">
              {restoreCandidate.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </InlineAlert>
        )}

        {restoreCandidate?.summary && !restoreCandidate.errors?.length && (
          <InlineAlert
            tone="info"
            title={`Valid backup file (${restoreCandidate.summary.brand})`}
            actions={
              <>
                <Button variant="secondary" onClick={() => handleConfirmRestore("merge")} leftIcon={<Copy size={16} />}>
                  Safe Merge with Current Data
                </Button>
                <Button variant="danger" onClick={() => setReplaceOpen(true)} leftIcon={<RotateCcw size={16} />}>
                  Replace All Current Data
                </Button>
                <Button variant="secondary" onClick={() => setRestoreCandidate(null)}>
                  Cancel
                </Button>
              </>
            }
          >
            <ul className="dsg-plain-list">
              <li>
                Inventory items: <strong>{restoreCandidate.summary.itemsCount}</strong>
              </li>
              <li>
                Queued labels: <strong>{restoreCandidate.summary.queueCount}</strong>
              </li>
              <li>
                Backup date:{" "}
                {restoreCandidate.summary.timestamp
                  ? new Date(restoreCandidate.summary.timestamp).toLocaleString()
                  : "Not specified"}
              </li>
              {restoreCandidate.summary.stockProfilesCount > 0 && (
                <li>Stock profiles: {restoreCandidate.summary.stockProfilesCount}</li>
              )}
              {restoreCandidate.summary.jobEventsCount > 0 && (
                <li>Job history events: {restoreCandidate.summary.jobEventsCount}</li>
              )}
              {restoreCandidate.summary.duplicateSkusCount > 0 && (
                <li>Backup contains {restoreCandidate.summary.duplicateSkusCount} duplicate SKU(s).</li>
              )}
            </ul>
            <p className="ui-help">
              Before applying, a safety snapshot of your current data is saved. Replace stays blocked if that snapshot
              cannot be saved.
            </p>
          </InlineAlert>
        )}

        {snapshotTimestamp && (
          <InlineAlert
            tone="warn"
            title={`Emergency safety snapshot saved at ${new Date(snapshotTimestamp).toLocaleString()}`}
            actions={
              <Button variant="secondary" onClick={requestRollback} leftIcon={<Undo2 size={16} />}>
                Roll Back
              </Button>
            }
          />
        )}

        {snapshotWarning && (
          <InlineAlert
            tone="warn"
            title="Safety copy is in browser storage only"
            onDismiss={() => setSnapshotWarning(null)}
          >
            <span>{snapshotWarning}</span>
          </InlineAlert>
        )}

        {snapshotError && (
          <InlineAlert
            tone="error"
            title="Replace All Blocked: Safety Snapshot Failed"
            actions={
              <Button
                variant="secondary"
                onClick={async () => {
                  const downloaded = await handleBackupExport();
                  if (downloaded) setHasSafetyBackupDownloaded(true);
                }}
                leftIcon={<Download size={16} />}
              >
                Download Safety Backup First
              </Button>
            }
          >
            <span>{snapshotError}</span>{" "}
            <span>To protect against permanent data loss, please download a safety backup before replacing.</span>
            {hasSafetyBackupDownloaded && (
              <span className="dsg-inline-status" role="status">
                <CheckCircle2 size={14} aria-hidden="true" focusable="false" />
                Safety backup downloaded. You can now proceed with Replace All.
              </span>
            )}
          </InlineAlert>
        )}
      </SettingsSection>
    </div>
  );

  const panels = {
    brand: renderBrandTab,
    printing: renderPrintingTab,
    backup: renderBackupTab,
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="App & Sticker Settings"
      description="Configure branding, printing defaults, hardware calibration, and backup"
      size="lg"
      closeOnOverlayClick
      closeOnEscape
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="dsg-set-split" data-testid="settings-workspace">
        <div
          role="tablist"
          aria-label="Settings categories"
          aria-orientation="vertical"
          className="ui-tabs dsg-set-tabs"
          data-testid="settings-controls"
        >
          {SETTINGS_TABS.map((tab, index) => {
            const active = settingsTab === tab.id;
            const Glyph = tab.icon;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                className="ui-tab"
                aria-selected={active}
                aria-controls={`panel-${tab.id}`}
                id={`tab-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setSettingsTab(tab.id)}
                onKeyDown={(e) => onTabKeyDown(e, index)}
              >
                <Glyph size={16} aria-hidden="true" focusable="false" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="dsg-set-content" data-testid="settings-content">
          {showSaved && (
            <div>
              <StatusChip tone="green" role="status">
                Saved
              </StatusChip>
            </div>
          )}
          {SETTINGS_TABS.map((tab) => (
            <div
              key={tab.id}
              role="tabpanel"
              id={`panel-${tab.id}`}
              aria-labelledby={`tab-${tab.id}`}
              hidden={settingsTab !== tab.id}
            >
              {panels[tab.id]()}
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        isOpen={replaceOpen}
        onClose={closeReplaceConfirm}
        title="Replace all local data?"
        message="This overwrites every item, setting, queued label and job history on this computer with the backup file. A safety snapshot is saved first."
        confirmText="Replace all data"
        cancelText="Keep local data"
        confirmDisabled={!replaceAcknowledged}
        onConfirm={() => {
          closeReplaceConfirm();
          handleConfirmRestore("replace");
        }}
      >
        <label className="ui-check">
          <input
            type="checkbox"
            checked={replaceAcknowledged}
            onChange={(e) => setReplaceAcknowledged(e.target.checked)}
          />
          <span>
            I understand the safety snapshot stays on this computer and is not a backup file. I have a backup of
            anything I need to keep.
          </span>
        </label>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={Boolean(rollbackSnapshot)}
        onClose={() => setRollbackSnapshot(null)}
        title="Roll back to the safety snapshot?"
        message={`Local data is replaced with the snapshot from ${
          rollbackSnapshot ? new Date(rollbackSnapshot.snapshotTimestamp).toLocaleString() : ""
        }.`}
        confirmText="Roll back"
        cancelText="Keep current data"
        onConfirm={confirmRollback}
      />
    </Modal>
  );
}

export default SettingsModal;
