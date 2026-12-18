import React, { useEffect, useRef, useState } from "react";
import { version as appVersion } from "../../../package.json";
import { useViewport } from "../../config/useViewport.js";
import { Upload, RotateCcw, Download, FileUp, Undo2, User, Printer, HardDrive, Copy, RefreshCw } from "lucide-react";
import { DEFAULT_SETTINGS, STICKER_COLOURS } from "../../config/tokens.js";
import { DEFAULT_QR_BASE_URL, QR_RESOLVER_STATUS, validateQrBaseUrl } from "../../utils/qrIdentity.js";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { exportBackupJson } from "../../utils/exportUtils.js";
import {
  validateBackupPayload,
  createPreRestoreSnapshot,
  createPreRollbackSnapshot,
  getPreRestoreSnapshot,
} from "../../utils/backupUtils.js";
import { MAX_CUT_BLEED_MM, MAX_CUT_GAP_MM } from "../../utils/cutterUtils.js";
import { PRINT_DEFAULT_KEYS, STICKER_DEFAULT_KEYS, resetSettings } from "../../utils/settingsDefaults.js";
import {
  collectJobHistoryBackup,
  collectProfileBackupWithNotes,
  collectPlacementBackup,
  leftOutNote,
} from "../../utils/profileBackup.js";
import { CalibrationPanel } from "../calibration/CalibrationPanel.jsx";
import { CutterCalibration } from "../calibration/CutterCalibration.jsx";
import { ConfirmDialog, Modal } from "./Modal.jsx";
import { Button } from "./Button.jsx";
import { Input, Select } from "./Input.jsx";
import { InlineAlert } from "./InlineAlert.jsx";
import { StatusChip } from "./StatusChip.jsx";

import { SoftwareUpdatePanel } from "./SoftwareUpdatePanel.jsx";

const SETTINGS_SEARCH_INDEX = [
  { tab: "brand", title: "Business name, phone & website", keywords: "brand company name phone website footer" },
  { tab: "brand", title: "Official logo upload & placement", keywords: "logo image upload white dark placement" },
  {
    tab: "brand",
    title: "Default sticker colour, font & QR code",
    keywords: "color colour font text size qr barcode url base",
  },
  { tab: "brand", title: "Reset sticker defaults", keywords: "reset restore defaults sticker" },
  {
    tab: "printing",
    title: "Paper size, thermal roll & orientation",
    keywords: "paper a4 a3 letter roll thermal printer orientation",
  },
  {
    tab: "printing",
    title: "Printer & vinyl cutter calibration",
    keywords: "calibration offset mm scale cut marks bleed gap",
  },
  { tab: "printing", title: "Reset paper and cutter defaults", keywords: "reset restore paper cutter" },
  {
    tab: "backup",
    title: "Export & restore local backup JSON",
    keywords: "backup export import json restore snapshot recovery",
  },
  { tab: "updates", title: "App version & software updates", keywords: "update version release desktop electron" },
];

const SETTINGS_TABS = [
  { id: "brand", label: "Brand & stickers", icon: User },
  { id: "printing", label: "Printing", icon: Printer },
  { id: "backup", label: "Backup", icon: HardDrive },
  { id: "updates", label: "Updates", icon: RefreshCw },
];

// The two resets. Each names what it changes and what it leaves alone, and asks first.
const RESET_GROUPS = {
  stickers: {
    keys: STICKER_DEFAULT_KEYS,
    title: "Reset sticker defaults?",
    message:
      "Colour, code type, text size, logo position and what shows on the sticker go back to the app defaults. Your business details, uploaded logo and QR link stay as they are.",
    done: "Sticker defaults restored.",
  },
  printing: {
    keys: PRINT_DEFAULT_KEYS,
    title: "Reset paper and cutter defaults?",
    message: `Paper goes back to ${DEFAULT_SETTINGS.paperSize}, cutter bleed to ${DEFAULT_SETTINGS.cutterBleedMm} mm, cutter gap to ${DEFAULT_SETTINGS.cutterGapMm} mm, and cut marks are turned off. Your saved printer and cutter calibration stays as it is.`,
    done: "Paper and cutter defaults restored.",
  },
};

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
 * App & sticker settings: four tabs, one subject each. Brand & stickers: the business details and how a sticker
 * looks. Printing: paper, cutter and calibration. Backup: export, import and roll back. Updates: the app's version.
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
  onBackupBusyChange, // told true while a backup export or a restore runs, so the update guard waits for it
  updater = null,
  initialTab = "brand",
  isPhone = false,
}) {
  const { isCompact } = useViewport();
  const fileInputRef = useRef(null);
  const backupInputRef = useRef(null);
  const tabRefs = useRef([]);
  const colourRefs = useRef([]);

  const [restoreCandidate, setRestoreCandidate] = useState(null);
  // Set when a Replace went ahead without a safety snapshot, so the note says the restore cannot be rolled back.
  const [snapshotMissing, setSnapshotMissing] = useState(null);
  // Notes saying what a backup or the safety snapshot left out because it is not valid.
  const [snapshotNote, setSnapshotNote] = useState(null);
  const [backupNote, setBackupNote] = useState(null);
  const [snapshotWarning, setSnapshotWarning] = useState(null);
  const [backupError, setBackupError] = useState(null);
  const [settingsTab, setSettingsTab] = useState(initialTab);
  const [settingsQuery, setSettingsQuery] = useState("");

  useEffect(() => {
    if (isOpen && initialTab) {
      setSettingsTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [snapshotTimestamp, setSnapshotTimestamp] = useState(null);
  const [showSaved, setShowSaved] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  // Replace needs the user to acknowledge that the safety snapshot is not a backup file.
  const [replaceAcknowledged, setReplaceAcknowledged] = useState(false);
  const closeReplaceConfirm = () => {
    setReplaceOpen(false);
    setReplaceAcknowledged(false);
  };
  const [rollbackSnapshot, setRollbackSnapshot] = useState(null);
  // The reset waiting for a yes ("stickers" or "printing"). The count remounts the number fields after a reset, so a
  // half-typed or refused number does not stay behind when the saved value was already the default.
  const [resetGroup, setResetGroup] = useState(null);
  const [resetCount, setResetCount] = useState(0);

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
  const qrBaseDraftCheck = validateQrBaseUrl(currentSettings.qrBaseUrl || DEFAULT_QR_BASE_URL, {
    allowLocalhost: currentSettings.qrResolverStatus === QR_RESOLVER_STATUS.staging,
  });

  const handleChange = (key, value) => {
    onSaveSettings({ ...currentSettings, [key]: value });
    setShowSaved(true);
  };

  const confirmReset = () => {
    onSaveSettings(resetSettings(currentSettings, RESET_GROUPS[resetGroup].keys));
    setResetCount((n) => n + 1);
    setResetGroup(null);
    setShowSaved(true);
    showToast?.(RESET_GROUPS[resetGroup].done);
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

  // Resolves to true when the export ran. A browser download cannot confirm that the file was saved.
  const runBackupExport = async () => {
    setBackupError(null);
    setBackupNote(null);
    let profiles;
    let dropped;
    let looksLeftOut;
    try {
      ({ backup: profiles, dropped, looksLeftOut } = await collectProfileBackupWithNotes());
    } catch (_) {
      setBackupError("The backup was not made: saved profiles, calibration or product designs could not be read.");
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
    const left =
      leftOutNote(dropped) ??
      (looksLeftOut ? "the saved category looks could not be read, so they were left out." : null);
    setBackupNote(left ? `The backup was made, but ${left}` : null);
    return true;
  };

  // The export counts as busy for its whole run, including when the modal closes mid-way.
  const handleBackupExport = async () => {
    onBackupBusyChange?.(true);
    try {
      return await runBackupExport();
    } finally {
      onBackupBusyChange?.(false);
    }
  };

  const handleBackupFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError(null);
    setBackupNote(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      setSnapshotMissing(null);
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

  const runConfirmRestore = async (mode) => {
    if (!restoreCandidate?.data) return;

    // 1. Save a safety snapshot before live data is changed. The items, queue and settings are always kept. The stock
    // profiles and calibration are kept too, unless they could not be read: then the snapshot leaves them out, and says so.
    let profiles;
    let dropped = null;
    let profilesUnreadable = false;
    try {
      ({ backup: profiles, dropped } = await collectProfileBackupWithNotes());
    } catch (_) {
      profiles = null;
      profilesUnreadable = true;
    }
    const snapshotResult = await createPreRestoreSnapshot({
      settings: currentSettings,
      items: allItems,
      queue: allQueue,
      profiles,
    });

    const left = dropped ? leftOutNote(dropped) : null;
    let snapshotNoteText = null;
    if (snapshotResult.ok && profilesUnreadable) {
      snapshotNoteText =
        "The safety snapshot was saved without the stock profiles and calibration, because they could not be read. Roll Back cannot restore them.";
    } else if (snapshotResult.ok && left) {
      snapshotNoteText = `The safety snapshot was saved, but ${left} Roll Back cannot restore it.`;
    }
    setSnapshotNote(snapshotNoteText);
    if (snapshotResult.ok) {
      setSnapshotTimestamp(snapshotResult.timestamp);
      setSnapshotMissing(null);
      setSnapshotWarning(snapshotResult.warning || null);
    } else {
      // The last snapshot on record is not the one for this restore, so its timestamp, and Roll Back with it, go.
      setSnapshotTimestamp(null);
      setSnapshotWarning(null);
      setSnapshotMissing(null);
    }

    // Acknowledgement is not a substitute for a recoverable safety copy.
    if (mode === "replace" && (!snapshotResult.ok || profilesUnreadable || Boolean(left))) {
      setBackupError(
        "Replace all data was blocked: a complete safety snapshot could not be saved. No inventory was replaced."
      );
      return;
    }

    // 2. Restore. The snapshot warning is not cleared here: it stays until the user dismisses it or a new snapshot replaces it.
    onRestoreBackup(restoreCandidate.data, mode);
    setRestoreCandidate(null);
  };

  // The safety snapshot and the restore count as busy until the restore has been handed to the app (the app counts
  // the apply itself). A Roll Back counts the same way.
  const withBackupBusy = async (work) => {
    onBackupBusyChange?.(true);
    try {
      await work();
    } finally {
      onBackupBusyChange?.(false);
    }
  };
  const handleConfirmRestore = (mode) => withBackupBusy(() => runConfirmRestore(mode));

  const requestRollback = async () => {
    setBackupError(null);
    const snapshot = await getPreRestoreSnapshot();
    if (!snapshot) {
      setBackupError("No pre-restore snapshot found.");
      return;
    }
    setRollbackSnapshot(snapshot);
  };

  // Roll Back replaces the live data (the restored backup plus the edits made since), so that data is saved first,
  // under its own key. The restore point stays for Roll Back. As for Replace, a copy that is not complete blocks
  // the Roll Back.
  const runConfirmRollback = async (snapshot) => {
    let profiles;
    let dropped = null;
    let profilesUnreadable = false;
    try {
      ({ backup: profiles, dropped } = await collectProfileBackupWithNotes());
    } catch (_) {
      profiles = null;
      profilesUnreadable = true;
    }
    const copyResult = await createPreRollbackSnapshot({
      settings: currentSettings,
      items: allItems,
      queue: allQueue,
      profiles,
    });
    const left = dropped ? leftOutNote(dropped) : null;
    if (!copyResult.ok || profilesUnreadable || Boolean(left)) {
      setBackupError(
        "Roll Back was blocked: a complete copy of the current data could not be saved. Nothing was rolled back."
      );
      return;
    }
    onRestoreBackup(snapshot, "replace");
    showToast?.("Rolled back to previous snapshot successfully.");
  };

  const confirmRollback = () => {
    const snapshot = rollbackSnapshot;
    setRollbackSnapshot(null);
    withBackupBusy(() => runConfirmRollback(snapshot));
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
      <SettingsSection title="Business details">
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
        <div className="dsg-grid2">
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
        </div>
      </SettingsSection>

      <SettingsSection title="Sticker look">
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

      <SettingsSection title="Shown on the sticker">
        <CheckRow checked={currentSettings.showPhone} onChange={(v) => handleChange("showPhone", v)}>
          Show phone number on stickers
        </CheckRow>
        <CheckRow checked={currentSettings.showCategoryBadge} onChange={(v) => handleChange("showCategoryBadge", v)}>
          Show category badge
        </CheckRow>
        <CheckRow checked={currentSettings.showIfFound} onChange={(v) => handleChange("showIfFound", v)}>
          Show &quot;If found&quot; on flight case labels
        </CheckRow>
        <CheckRow checked={currentSettings.codeOnSmallLabels} onChange={(v) => handleChange("codeOnSmallLabels", v)}>
          Codes on small labels (≤19mm)
        </CheckRow>
      </SettingsSection>

      <SettingsSection title="QR link">
        <Input
          label="Approved QR Base URL"
          value={currentSettings.qrBaseUrl || DEFAULT_QR_BASE_URL}
          onChange={(v) => handleChange("qrBaseUrl", v)}
          placeholder="https://babinrentals.com"
          error={!qrBaseDraftCheck.ok ? qrBaseDraftCheck.error : null}
          help="HTTPS origin used for dual-purpose QR links (/e/<token>). Only approved origins are accepted on scan."
        />
        <Select
          label="Public resolver status"
          name="qr-resolver-status"
          value={currentSettings.qrResolverStatus || QR_RESOLVER_STATUS.unverified}
          onChange={(v) => handleChange("qrResolverStatus", v)}
          options={[
            { value: QR_RESOLVER_STATUS.unverified, label: "Unverified (warn before printing links)" },
            { value: QR_RESOLVER_STATUS.staging, label: "Staging / Test route" },
            { value: QR_RESOLVER_STATUS.verified, label: "Verified production resolver" },
          ]}
        />
      </SettingsSection>

      <div className="dsg-row">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<RotateCcw size={14} />}
          onClick={() => setResetGroup("stickers")}
        >
          Reset sticker defaults
        </Button>
      </div>
    </div>
  );

  const renderPrintingTab = () => (
    <div className="dsg-stack">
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
            key={`bleed-${resetCount}`}
            label="Cutter Bleed (mm)"
            value={Number(currentSettings.cutterBleedMm)}
            min={0}
            max={MAX_CUT_BLEED_MM}
            step={0.5}
            onCommit={(n) => handleChange("cutterBleedMm", n)}
          />
          <NumberSetting
            key={`gap-${resetCount}`}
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
        <CheckRow checked={currentSettings.showCutMarks} onChange={(v) => handleChange("showCutMarks", v)}>
          Show cut marks
        </CheckRow>
      </SettingsSection>

      <div className="dsg-row">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<RotateCcw size={14} />}
          onClick={() => setResetGroup("printing")}
        >
          Reset paper and cutter defaults
        </Button>
      </div>

      <p className="ui-help">
        Measure a printed test sheet and a cut test once, and save the correction. Printing and cutting use it from then
        on. Nothing changes until you save, and each save keeps the previous version.
      </p>
      <details className="dsg-disclosure" data-testid="settings-printer-calibration" open>
        <summary>Printer calibration (offset &amp; scale)</summary>
        <SettingsSection title="Printer calibration">
          <CalibrationPanel settings={currentSettings} showToast={showToast} paperSize={currentSettings.paperSize} />
        </SettingsSection>
      </details>
      <details className="dsg-disclosure" data-testid="settings-cutter-calibration" open>
        <summary>Cutter calibration (vinyl sheet alignment)</summary>
        <SettingsSection title="Cutter calibration">
          <CutterCalibration showToast={showToast} isPhone={isPhone} />
        </SettingsSection>
      </details>
    </div>
  );

  const renderBackupTab = () => (
    <div className="dsg-stack">
      <SettingsSection title="Export backup">
        <p className="ui-help">
          Creates a backup including settings, items, print queue, saved product designs, category looks, stock
          profiles, printer/cutter calibration, job history, and placement guides. A saved calibration profile that is
          not valid is left out, and the backup says so.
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

        {backupNote && (
          <InlineAlert tone="warn" title="Some saved data was left out" onDismiss={() => setBackupNote(null)}>
            {backupNote}
          </InlineAlert>
        )}
      </SettingsSection>

      <SettingsSection title="Import backup">
        <p className="ui-help">
          Restore from a previously exported backup file. Replace mode overwrites local data, except job history, which
          is merged. Merge mode adds missing items, and takes the backup's values for items and settings it already has.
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
                <Button
                  variant="danger"
                  onClick={() => {
                    setReplaceAcknowledged(false);
                    setReplaceOpen(true);
                  }}
                  leftIcon={<RotateCcw size={16} />}
                >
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
              Before applying, a complete safety snapshot of your current data is saved. If that snapshot cannot be
              saved, Replace all data is blocked and no inventory is changed.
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

        {snapshotMissing && (
          <InlineAlert tone="warn" title="No safety snapshot was saved" onDismiss={() => setSnapshotMissing(null)}>
            <span>{snapshotMissing} The restore that followed cannot be rolled back.</span>
          </InlineAlert>
        )}

        {snapshotNote && (
          <InlineAlert tone="warn" title="Some saved calibration was left out" onDismiss={() => setSnapshotNote(null)}>
            <span>{snapshotNote}</span>
          </InlineAlert>
        )}
      </SettingsSection>
    </div>
  );

  const panels = {
    brand: renderBrandTab,
    printing: renderPrintingTab,
    backup: renderBackupTab,
    updates: () => <SoftwareUpdatePanel updater={updater} appVersion={appVersion} />,
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="App & Sticker Settings"
      description="Brand and sticker look, printing, backup and updates"
      size="lg"
      closeOnOverlayClick
      closeOnEscape
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="settings-search-bar">
        <input
          type="search"
          className="ui-input"
          aria-label="Search settings"
          placeholder="Search settings (e.g. logo, QR, bleed, calibration, backup)..."
          value={settingsQuery}
          onChange={(e) => setSettingsQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && settingsQuery.trim()) {
              const first = SETTINGS_SEARCH_INDEX.find((item) =>
                `${item.title} ${item.keywords}`.toLowerCase().includes(settingsQuery.trim().toLowerCase())
              );
              if (first) {
                e.preventDefault();
                setSettingsTab(first.tab);
                setSettingsQuery("");
              }
            }
          }}
        />
        {settingsQuery.trim() && (
          <div className="settings-search-results" role="region" aria-label="Matching settings">
            {SETTINGS_SEARCH_INDEX.filter((item) =>
              `${item.title} ${item.keywords}`.toLowerCase().includes(settingsQuery.trim().toLowerCase())
            ).map((match) => (
              <button
                key={`${match.tab}-${match.title}`}
                type="button"
                className="ui-chip"
                onClick={() => {
                  setSettingsTab(match.tab);
                  setSettingsQuery("");
                }}
              >
                {match.title} ({SETTINGS_TABS.find((t) => t.id === match.tab)?.label})
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="dsg-set-split" data-testid="settings-workspace">
        <div
          role="tablist"
          aria-label="Settings categories"
          aria-orientation={isCompact ? "horizontal" : "vertical"}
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
        message="This overwrites every item, setting, queued label, stock profile and calibration on this computer with the backup file. Job history is merged, not replaced. A complete safety snapshot is required before replacing data."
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
        isOpen={Boolean(resetGroup)}
        onClose={() => setResetGroup(null)}
        title={RESET_GROUPS[resetGroup]?.title}
        message={RESET_GROUPS[resetGroup]?.message}
        confirmText="Reset"
        cancelText="Keep my settings"
        onConfirm={confirmReset}
      />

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
