import React, { useState, useRef, useEffect } from "react";
import {
  X,
  Upload,
  RotateCcw,
  Download,
  FileUp,
  Undo2,
  ShieldAlert,
  CheckCircle2,
  User,
  Printer,
  HardDrive,
  Copy,
} from "lucide-react";
import { C, DEFAULT_SETTINGS, STICKER_COLOURS } from "../../config/tokens.js";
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
import { Modal } from "./Modal.jsx";
import { Button } from "./Button.jsx";
import { Input, Select } from "./Input.jsx";

const SETTINGS_TABS = [
  { id: "brand", label: "Brand", icon: <User size={14} /> },
  { id: "printing", label: "Printing", icon: <Printer size={14} /> },
  { id: "backup", label: "Backup", icon: <HardDrive size={14} /> },
];

const SECTION_STYLE = { border: "none", padding: 0, margin: 0 };
const LEGEND_STYLE = { fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 };
const CHECKBOX_ROW_STYLE = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  fontSize: 12,
  color: C.white,
  cursor: "pointer",
  minHeight: 32,
};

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

  const [restoreCandidate, setRestoreCandidate] = useState(null);
  const [snapshotError, setSnapshotError] = useState(null);
  const [settingsTab, setSettingsTab] = useState("brand");
  const [hasSafetyBackupDownloaded, setHasSafetyBackupDownloaded] = useState(false);
  const [snapshotTimestamp, setSnapshotTimestamp] = useState(null);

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

  const handleBackupExport = async () => {
    let profiles;
    try {
      profiles = await collectProfileBackup();
    } catch (_) {
      showToast?.("The backup was not made: the saved stock profiles and calibration could not be read.", "error");
      return;
    }
    let jobHistory;
    try {
      jobHistory = await collectJobHistoryBackup();
    } catch (_) {
      showToast?.("The backup was not made: the job history could not be read.", "error");
      return;
    }
    let placement;
    try {
      placement = await collectPlacementBackup();
    } catch (_) {
      showToast?.("The backup was not made: saved placement guides could not be read.", "error");
      return;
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
    exportBackupJson(backupPayload, `babin-rentals-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };

  const handleBackupFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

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
      if (snapshotResult.warning) showToast?.(snapshotResult.warning, "error");
    } else {
      // A Replace is blocked unless the snapshot was saved or the user has downloaded a safety backup.
      const safetyCheck = canSafelyRestore({ mode, snapshotResult });
      if (!safetyCheck.allowed && !hasSafetyBackupDownloaded) {
        setSnapshotError(safetyCheck.reason);
        return;
      }
    }

    // 2. Restore.
    onRestoreBackup(restoreCandidate.data, mode);
    setRestoreCandidate(null);
    setSnapshotError(null);
    setHasSafetyBackupDownloaded(false);
  };

  const handleRollbackSnapshot = async () => {
    const snapshot = await getPreRestoreSnapshot();
    if (!snapshot) {
      showToast?.("No pre-restore snapshot found.", "error");
      return;
    }
    if (window.confirm(`Roll back to snapshot from ${new Date(snapshot.snapshotTimestamp).toLocaleString()}?`)) {
      onRestoreBackup(snapshot, "replace");
      showToast?.("Rolled back to previous snapshot successfully.", "success");
    }
  };

  const renderBrandTab = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <fieldset style={SECTION_STYLE}>
        <legend style={LEGEND_STYLE}>Brand & Contact</legend>
        <div className="studio-modal-grid">
          <Input
            label="Company / Brand Name"
            value={currentSettings.brand}
            onChange={(v) => handleChange("brand", v)}
            placeholder="e.g. Babin Rentals"
            required
          />
          <Input
            label="Contact Phone"
            type="tel"
            value={currentSettings.phone}
            onChange={(v) => handleChange("phone", v)}
            placeholder="e.g. 9712052571"
          />
          <Input
            label="Website Domain"
            value={currentSettings.website}
            onChange={(v) => handleChange("website", v)}
            placeholder="e.g. babinrentals.com"
          />
          <Input
            label="Sticker Ownership Caption"
            value={currentSettings.propertyText}
            onChange={(v) => handleChange("propertyText", v)}
            placeholder="e.g. PROPERTY OF BABIN RENTALS"
          />
        </div>
      </fieldset>

      <fieldset style={SECTION_STYLE}>
        <legend style={LEGEND_STYLE}>Brand Logo</legend>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button variant="secondary" onClick={() => fileInputRef.current?.click()} leftIcon={<Upload size={14} />}>
                Upload Custom Logo (PNG / SVG)
              </Button>
              {currentSettings.customLogo && (
                <Button
                  variant="secondary"
                  onClick={() => handleChange("customLogo", null)}
                  leftIcon={<RotateCcw size={14} />}
                >
                  Reset to Default
                </Button>
              )}
            </div>
            <div style={{ fontSize: 11, color: C.muted }}>
              Use black artwork on a white or transparent background so it prints clearly.
            </div>
            <input
              id="logo-upload"
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml"
              onChange={handleLogoUpload}
              style={{ display: "none" }}
            />
          </div>
          <div
            style={{
              width: 90,
              height: 48,
              background: "#FFFFFF",
              border: `1px solid ${C.border}`,
              borderRadius: 6,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 4,
              overflow: "hidden",
            }}
          >
            <img
              src={currentSettings.customLogo || STICKER_LOGO}
              alt={`${currentSettings.brand} logo`}
              style={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }}
            />
          </div>
        </div>
      </fieldset>

      <fieldset style={SECTION_STYLE}>
        <legend style={LEGEND_STYLE}>Default Sticker Colour</legend>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {STICKER_COLOURS.map((colour) => (
            <label
              key={colour.id}
              className="theme-choice"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
                padding: "10px 16px",
                border: `2px solid ${currentSettings.defaultTheme === colour.id ? C.red : C.border}`,
                borderRadius: 8,
                cursor: "pointer",
                transition: "all .15s",
              }}
            >
              <input
                type="radio"
                name="default-theme"
                value={colour.id}
                checked={currentSettings.defaultTheme === colour.id}
                onChange={() => handleChange("defaultTheme", colour.id)}
                className="sr-only"
              />
              <div
                aria-hidden="true"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 6,
                  background: colour.swatch,
                  border: "1px solid rgba(0,0,0,0.1)",
                }}
              />
              <span style={{ fontSize: 12, fontWeight: 600, color: C.white }}>{colour.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );

  const renderPrintingTab = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <fieldset style={SECTION_STYLE}>
        <legend style={LEGEND_STYLE}>Defaults & Barcode Options</legend>
        <div className="studio-modal-grid">
          <div>
            <Select
              label="Default Code Display"
              value={currentSettings.defaultCodeType}
              onChange={(v) => handleChange("defaultCodeType", v)}
              options={[
                { value: "qr", label: "Scannable 2D QR Code (Recommended)" },
                { value: "barcode", label: "1D Barcode (Code 128)" },
                { value: "none", label: "No Code (Logo + Text only)" },
              ]}
            />
            <label style={{ ...CHECKBOX_ROW_STYLE, marginTop: 8 }}>
              <input
                type="checkbox"
                checked={Boolean(currentSettings.codeOnSmallLabels)}
                onChange={(e) => handleChange("codeOnSmallLabels", e.target.checked)}
              />
              Show code on small labels (19 mm and under)
            </label>
          </div>

          <Select
            label="Smart Logo Placement"
            value={currentSettings.logoPlacement || "left"}
            onChange={(v) => handleChange("logoPlacement", v)}
            options={[
              { value: "left", label: "Left Column (Classic Studio Layout)" },
              { value: "header", label: "Top Header Bar (Modern Asset Tag)" },
              { value: "hidden", label: "Hidden (Maximum Text Room)" },
            ]}
          />

          <Select
            label="Typography & Font Scaling"
            value={currentSettings.fontScale || "standard"}
            onChange={(v) => handleChange("fontScale", v)}
            options={[
              { value: "standard", label: "Standard (Balanced Legibility)" },
              { value: "large", label: "Large (High-Visibility Warehouse View)" },
              { value: "compact", label: "Compact (Dense for Long Names)" },
            ]}
          />

          <Select
            label="Default Paper / Output Mode"
            value={currentSettings.paperSize}
            onChange={(v) => handleChange("paperSize", v)}
            options={[
              { value: "A4", label: "A4 Sheet (Optimal 2D Bin Packing)" },
              { value: "A3", label: "A3 Sheet (297 × 420 mm; compatible printer required)" },
              { value: "Letter", label: "US Letter Sheet" },
              { value: "Roll", label: "Continuous Thermal Roll (1 Label / Page)" },
            ]}
          />

          <Input
            id="cutterBleedInput"
            type="number"
            label="Cutter Sheet Bleed (mm)"
            min="0"
            max={MAX_CUT_BLEED_MM}
            step="0.5"
            value={currentSettings.cutterBleedMm}
            onChange={(v) => handleChange("cutterBleedMm", v)}
          />

          <Input
            id="cutterGapInput"
            type="number"
            label="Cutter Sheet Gap (mm)"
            min="0"
            max={MAX_CUT_GAP_MM}
            step="0.5"
            value={currentSettings.cutterGapMm}
            onChange={(v) => handleChange("cutterGapMm", v)}
          />

          <div style={{ gridColumn: "1 / -1", fontSize: 11, color: C.muted, lineHeight: 1.4 }}>
            Bleed: colour printed past each cut line, so a slightly off cut shows no white edge (0 to {MAX_CUT_BLEED_MM}{" "}
            mm). Gap: space between labels, never less than two bleeds. Used only on vinyl cutter sheets.
          </div>
        </div>
      </fieldset>

      <fieldset style={SECTION_STYLE}>
        <legend style={LEGEND_STYLE}>Printed Content</legend>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={CHECKBOX_ROW_STYLE}>
            <input
              type="checkbox"
              checked={currentSettings.showPhone !== false}
              onChange={(e) => handleChange("showPhone", e.target.checked)}
            />
            Print Contact Phone on Standard & Large Labels
          </label>
          <label style={CHECKBOX_ROW_STYLE}>
            <input
              type="checkbox"
              checked={currentSettings.showIfFound !== false}
              onChange={(e) => handleChange("showIfFound", e.target.checked)}
            />
            Print &quot;If found, please call&quot; on Flight Case Labels
          </label>
          <label style={CHECKBOX_ROW_STYLE}>
            <input
              type="checkbox"
              checked={currentSettings.showCategoryBadge !== false}
              onChange={(e) => handleChange("showCategoryBadge", e.target.checked)}
            />
            Display Equipment Category Badge & Icon
          </label>
        </div>
      </fieldset>

      <fieldset style={SECTION_STYLE}>
        <legend style={LEGEND_STYLE}>Printer & Cutter Calibration</legend>
        <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.4, marginBottom: 12 }}>
          Measure a printed test sheet and a cut test once, and save the correction. Printing and cutting use it from
          then on. Nothing changes until you save, and each save keeps the previous version.
        </div>
        <CalibrationPanel settings={currentSettings} showToast={showToast} paperSize={currentSettings.paperSize} />
        <div style={{ marginTop: 18, borderTop: `1px solid ${C.border}`, paddingTop: 14 }}>
          <CutterCalibration showToast={showToast} isPhone={isPhone} />
        </div>
      </fieldset>
    </div>
  );

  const renderBackupTab = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <fieldset style={SECTION_STYLE}>
        <legend style={LEGEND_STYLE}>Backup, Restore & Rollback</legend>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, margin: "0 0 12px" }}>
          Creates a complete backup including settings, items, print queue, stock profiles, printer/cutter calibration,
          job history, and placement guides.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Button onClick={handleBackupExport} leftIcon={<Download size={14} />}>
            Export Full Backup (.json)
          </Button>
          <Button variant="secondary" onClick={() => backupInputRef.current?.click()} leftIcon={<FileUp size={14} />}>
            Import Backup (.json)
          </Button>
          <input
            id="backup-upload"
            ref={backupInputRef}
            type="file"
            accept=".json"
            onChange={handleBackupFileSelect}
            style={{ display: "none" }}
          />
        </div>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, margin: "12px 0 0" }}>
          Restore from a previously exported backup file.{" "}
          <strong style={{ color: C.red }}>Replace mode overwrites all local data.</strong> Merge mode adds missing
          items.
        </p>

        {snapshotTimestamp && (
          <div
            style={{
              marginTop: 16,
              padding: 12,
              background: "var(--tint-amber)",
              border: "1px solid var(--orange)",
              borderRadius: 6,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: C.white }}>
                <ShieldAlert size={16} color="var(--orange)" />
                <span>Emergency safety snapshot saved at {new Date(snapshotTimestamp).toLocaleString()}</span>
              </div>
              <Button variant="secondary" onClick={handleRollbackSnapshot} leftIcon={<Undo2 size={14} />}>
                Roll Back
              </Button>
            </div>
          </div>
        )}

        {restoreCandidate && (
          <div
            style={{
              marginTop: 16,
              padding: 16,
              background: restoreCandidate.errors.length ? "var(--tint-red)" : "var(--tint-blue)",
              border: `1px solid ${restoreCandidate.errors.length ? C.red : C.blue}`,
              borderRadius: 8,
            }}
          >
            {restoreCandidate.errors.length > 0 ? (
              <div role="alert">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    color: C.red,
                    fontWeight: 700,
                    fontSize: 13,
                    marginBottom: 8,
                  }}
                >
                  <ShieldAlert size={16} />
                  <span>Backup Validation Failed</span>
                </div>
                <ul style={{ paddingLeft: 20, fontSize: 12, color: C.white, lineHeight: 1.5, margin: 0 }}>
                  {restoreCandidate.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setRestoreCandidate(null)}
                  style={{ marginTop: 12 }}
                >
                  Dismiss
                </Button>
              </div>
            ) : (
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    color: C.blue,
                    fontWeight: 700,
                    fontSize: 13,
                    marginBottom: 8,
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>Valid Backup File ({restoreCandidate.summary.brand})</span>
                </div>
                <ul style={{ paddingLeft: 20, fontSize: 12, color: C.white, lineHeight: 1.6, margin: "0 0 12px" }}>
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
                    <li style={{ color: "var(--orange)" }}>
                      Backup contains {restoreCandidate.summary.duplicateSkusCount} duplicate SKU(s).
                    </li>
                  )}
                </ul>
                <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
                  Before applying, a safety snapshot of your current data is saved. Replace stays blocked if that
                  snapshot cannot be saved.
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Button
                    variant="danger"
                    onClick={() => handleConfirmRestore("replace")}
                    leftIcon={<RotateCcw size={14} />}
                  >
                    Replace All Current Data
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => handleConfirmRestore("merge")}
                    leftIcon={<Copy size={14} />}
                  >
                    Safe Merge with Current Data
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setRestoreCandidate(null);
                      setSnapshotError(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>

                {snapshotError && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 14,
                      padding: 12,
                      background: "var(--tint-red)",
                      border: `1px solid ${C.red}`,
                      borderRadius: 6,
                    }}
                  >
                    <div
                      style={{
                        color: C.red,
                        fontWeight: 700,
                        fontSize: 12,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginBottom: 6,
                      }}
                    >
                      <ShieldAlert size={15} />
                      <span>Replace All Blocked: Safety Snapshot Failed</span>
                    </div>
                    <div style={{ fontSize: 11, color: C.white, lineHeight: 1.5, marginBottom: 10 }}>
                      {snapshotError}
                      <br />
                      To protect against permanent data loss, please download a safety backup before replacing.
                    </div>
                    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                      <Button
                        size="sm"
                        onClick={() => {
                          handleBackupExport();
                          setHasSafetyBackupDownloaded(true);
                        }}
                        leftIcon={<Download size={13} />}
                      >
                        Download Safety Backup First
                      </Button>
                      {hasSafetyBackupDownloaded && (
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            color: C.green,
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                        >
                          <CheckCircle2 size={13} />
                          Safety backup downloaded. You can now proceed with Replace All.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </fieldset>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="App & Sticker Settings"
      description="Configure branding, printing defaults, hardware calibration, and backup"
      size="xl"
      closeOnOverlayClick
      closeOnEscape
      footer={
        <Button variant="secondary" onClick={onClose} leftIcon={<X size={14} />}>
          Close
        </Button>
      }
    >
      <div className="studio-settings-layout" data-testid="settings-workspace">
        <div
          role="tablist"
          aria-label="Settings sections"
          aria-orientation="vertical"
          className="studio-settings-tabs"
          data-testid="settings-controls"
        >
          {SETTINGS_TABS.map((tab) => {
            const active = settingsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`panel-${tab.id}`}
                id={`tab-${tab.id}`}
                onClick={() => setSettingsTab(tab.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 16px",
                  background: active ? "rgba(215,25,32,0.1)" : "transparent",
                  border: `1px solid ${active ? C.red : "transparent"}`,
                  borderBottom: `2px solid ${active ? C.red : "transparent"}`,
                  color: active ? C.red : C.muted,
                  fontWeight: 600,
                  fontSize: 12,
                  cursor: "pointer",
                  borderRadius: 6,
                  transition: "all .15s",
                }}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="studio-settings-content" data-testid="settings-content">
          <div role="tabpanel" id="panel-brand" aria-labelledby="tab-brand" hidden={settingsTab !== "brand"}>
            {settingsTab === "brand" && renderBrandTab()}
          </div>
          <div role="tabpanel" id="panel-printing" aria-labelledby="tab-printing" hidden={settingsTab !== "printing"}>
            {settingsTab === "printing" && renderPrintingTab()}
          </div>
          <div role="tabpanel" id="panel-backup" aria-labelledby="tab-backup" hidden={settingsTab !== "backup"}>
            {settingsTab === "backup" && renderBackupTab()}
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default SettingsModal;
