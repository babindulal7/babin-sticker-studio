import React, { useState, useRef, useEffect } from "react";
import {
  X,
  Upload,
  RotateCcw,
  Download,
  FileUp,
  Undo2,
  ShieldAlert,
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
import { Input } from "./Input.jsx";
import { Select } from "./Input.jsx";
import { CONCEPT_ICONS, Icon } from "./Icon.jsx";

const SETTINGS_TABS = [
  { id: "brand", label: "Brand", icon: <User size={14} /> },
  { id: "printing", label: "Printing", icon: <Printer size={14} /> },
  { id: "backup", label: "Backup", icon: <HardDrive size={14} /> },
];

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
  const [, setHasSafetyBackupDownloaded] = useState(false);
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

    if (mode === "replace") {
      // The snapshot comes first: whether Replace All may go ahead depends on whether it was saved.
      const snapshotResult = await createPreRestoreSnapshot({
        settings: currentSettings,
        items: allItems,
        queue: allQueue,
      });
      const safetyCheck = canSafelyRestore({ mode, snapshotResult });
      if (!safetyCheck.allowed) {
        setSnapshotError(safetyCheck.reason);
        return;
      }
    }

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

  const labelStyle = {
    display: "block",
    fontSize: 11,
    fontWeight: 700,
    color: C.muted,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    marginBottom: 5,
  };

  // Render brand tab content
  const renderBrandTab = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>Brand & Contact</legend>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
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
        </div>
      </fieldset>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>Logo</legend>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label htmlFor="logo-upload" style={labelStyle}>
              Custom Logo
            </label>
            <input
              id="logo-upload"
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoUpload}
              style={{ display: "none" }}
            />
            <Button variant="secondary" onClick={() => fileInputRef.current?.click()} leftIcon={<Upload size={14} />}>
              Upload Logo
            </Button>
            {currentSettings.customLogo && (
              <Button
                variant="secondary"
                onClick={() => handleChange("customLogo", null)}
                leftIcon={<Icon as={CONCEPT_ICONS.remove} size="sm" />}
              >
                Remove
              </Button>
            )}
          </div>
          <div
            style={{
              width: 80,
              height: 80,
              border: `1px solid ${C.border}`,
              borderRadius: 8,
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "var(--surface2)",
            }}
          >
            <img
              src={currentSettings.customLogo || STICKER_LOGO}
              alt={`${currentSettings.brand} logo`}
              style={{
                maxWidth: "100%",
                maxHeight: "100%",
                objectFit: "contain",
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
      </fieldset>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>Sticker Colours</legend>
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

  // Render printing tab content
  const renderPrintingTab = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>
          Default Code & Layout
        </legend>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 16,
          }}
        >
          <Select
            label="Default Code Type"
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
            value={currentSettings.fontScale}
            onChange={(v) => handleChange("fontScale", v)}
            options={[
              { value: "compact", label: "Compact" },
              { value: "standard", label: "Standard" },
              { value: "large", label: "Large" },
            ]}
          />
        </div>
      </fieldset>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>Paper & Cutting</legend>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 16,
          }}
        >
          <Select
            label="Paper Size"
            value={currentSettings.paperSize}
            onChange={(v) => handleChange("paperSize", v)}
            options={[
              { value: "A4", label: "A4" },
              { value: "Letter", label: "Letter" },
              { value: "Roll", label: "Roll" },
            ]}
          />
          <Input
            type="number"
            label="Cutter Bleed (mm)"
            value={String(currentSettings.cutterBleedMm)}
            onChange={(v) => handleChange("cutterBleedMm", Number(v))}
            min={0}
            max={MAX_CUT_BLEED_MM}
          />
          <Input
            type="number"
            label="Cutter Gap (mm)"
            value={String(currentSettings.cutterGapMm)}
            onChange={(v) => handleChange("cutterGapMm", Number(v))}
            min={0}
            max={MAX_CUT_GAP_MM}
          />
        </div>
      </fieldset>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>Toggles</legend>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", minHeight: 32 }}>
            <input
              type="checkbox"
              checked={currentSettings.showPhone}
              onChange={(e) => handleChange("showPhone", e.target.checked)}
              style={{ width: 18, height: 18, accentColor: C.red }}
            />
            <span style={{ fontSize: 13, color: C.white }}>Show phone number on stickers</span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", minHeight: 32 }}>
            <input
              type="checkbox"
              checked={currentSettings.showCategoryBadge}
              onChange={(e) => handleChange("showCategoryBadge", e.target.checked)}
              style={{ width: 18, height: 18, accentColor: C.red }}
            />
            <span style={{ fontSize: 13, color: C.white }}>Show category badge</span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", minHeight: 32 }}>
            <input
              type="checkbox"
              checked={currentSettings.showCutMarks}
              onChange={(e) => handleChange("showCutMarks", e.target.checked)}
              style={{ width: 18, height: 18, accentColor: C.red }}
            />
            <span style={{ fontSize: 13, color: C.white }}>Show cut marks</span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", minHeight: 32 }}>
            <input
              type="checkbox"
              checked={currentSettings.showIfFound}
              onChange={(e) => handleChange("showIfFound", e.target.checked)}
              style={{ width: 18, height: 18, accentColor: C.red }}
            />
            <span style={{ fontSize: 13, color: C.white }}>Show "If found" on flight case labels</span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", minHeight: 32 }}>
            <input
              type="checkbox"
              checked={currentSettings.codeOnSmallLabels}
              onChange={(e) => handleChange("codeOnSmallLabels", e.target.checked)}
              style={{ width: 18, height: 18, accentColor: C.red }}
            />
            <span style={{ fontSize: 13, color: C.white }}>Codes on small labels (≤19mm)</span>
          </label>
        </div>
      </fieldset>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>
          Hardware Calibration
        </legend>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <CalibrationPanel settings={currentSettings} onChange={handleChange} showToast={showToast} />
          <CutterCalibration
            settings={currentSettings}
            onChange={handleChange}
            showToast={showToast}
            isPhone={isPhone}
          />
        </div>
      </fieldset>
    </div>
  );

  // Render backup tab content
  const renderBackupTab = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>Export Backup</legend>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
          Creates a complete backup including settings, items, print queue, stock profiles, printer/cutter calibration,
          job history, and placement guides.
        </p>
        <Button onClick={handleBackupExport} leftIcon={<Download size={14} />}>
          Export Backup
        </Button>
      </fieldset>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 12 }}>Import Backup</legend>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
          Restore from a previously exported backup file.
          <strong style={{ color: "var(--error-text)" }}>Replace mode overwrites all local data.</strong>
          Merge mode adds missing items.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label htmlFor="backup-upload" style={labelStyle}>
              Backup File (.json)
            </label>
            <input
              id="backup-upload"
              ref={backupInputRef}
              type="file"
              accept=".json"
              onChange={handleBackupFileSelect}
              style={{ display: "none" }}
            />
            <Button variant="secondary" onClick={() => backupInputRef.current?.click()} leftIcon={<FileUp size={14} />}>
              Select File
            </Button>
          </div>

          {!!restoreCandidate?.errors?.length && (
            <div
              role="alert"
              style={{
                padding: 12,
                background: "var(--tint-red)",
                border: `1px solid ${C.red}`,
                borderRadius: 6,
                color: C.red,
                fontSize: 12,
              }}
            >
              <strong>Invalid backup file:</strong>
              <ul style={{ margin: "8px 0 0 20px", padding: 0 }}>
                {restoreCandidate.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {restoreCandidate?.summary && !restoreCandidate.errors?.length && (
            <div
              role="status"
              style={{
                padding: 12,
                background: "var(--tint-green)",
                border: `1px solid ${C.green}`,
                borderRadius: 6,
              }}
            >
              <strong style={{ color: C.green }}>Valid backup ready to restore:</strong>
              <ul style={{ margin: "8px 0 0 20px", padding: 0, fontSize: 12, color: C.white }}>
                {restoreCandidate.summary.settings && <li>Settings</li>}
                {restoreCandidate.summary.items && <li>{restoreCandidate.summary.items} items</li>}
                {restoreCandidate.summary.queue && <li>{restoreCandidate.summary.queue} queued labels</li>}
                {restoreCandidate.summary.profiles && <li>Stock profiles</li>}
                {restoreCandidate.summary.jobHistory && <li>Job history</li>}
                {restoreCandidate.summary.placement && <li>Placement guides</li>}
              </ul>
              <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
                <Button variant="secondary" onClick={() => handleConfirmRestore("merge")} leftIcon={<Copy size={14} />}>
                  Merge (Add Missing)
                </Button>
                <Button
                  onClick={() => handleConfirmRestore("replace")}
                  variant="danger"
                  leftIcon={<RotateCcw size={14} />}
                >
                  Replace (Overwrite All)
                </Button>
              </div>
            </div>
          )}

          {snapshotTimestamp && (
            <div
              style={{
                padding: 12,
                background: "var(--tint-amber)",
                border: `1px solid var(--orange)`,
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
                  <Icon as={ShieldAlert} size="md" style={{ color: "var(--orange)" }} />
                  <span>Emergency safety snapshot saved at {new Date(snapshotTimestamp).toLocaleString()}</span>
                </div>
                <Button variant="danger" onClick={handleRollbackSnapshot} leftIcon={<Undo2 size={14} />}>
                  Roll Back
                </Button>
              </div>
            </div>
          )}

          {snapshotError && (
            <div
              role="alert"
              style={{
                padding: 12,
                background: "var(--tint-red)",
                border: `1px solid ${C.red}`,
                borderRadius: 6,
                color: C.red,
              }}
            >
              {snapshotError}
            </div>
          )}
        </div>
      </fieldset>
    </div>
  );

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
          <X size={14} />
          <span>Close</span>
        </Button>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Tab navigation */}
        <div
          role="tablist"
          aria-label="Settings categories"
          style={{
            display: "flex",
            gap: 4,
            borderBottom: `1px solid ${C.border}`,
            paddingBottom: 8,
          }}
        >
          {SETTINGS_TABS.map((tab) => {
            const active = settingsTab === tab.id;
            return (
              <button
                key={tab.id}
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
                  borderRadius: "6px 6px 0 0",
                  transition: "all .15s",
                }}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab panels */}
        <div role="tabpanel" id="panel-brand" aria-labelledby="tab-brand" hidden={settingsTab !== "brand"}>
          {renderBrandTab()}
        </div>
        <div role="tabpanel" id="panel-printing" aria-labelledby="tab-printing" hidden={settingsTab !== "printing"}>
          {renderPrintingTab()}
        </div>
        <div role="tabpanel" id="panel-backup" aria-labelledby="tab-backup" hidden={settingsTab !== "backup"}>
          {renderBackupTab()}
        </div>
      </div>
    </Modal>
  );
}

export default SettingsModal;
