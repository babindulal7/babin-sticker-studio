import React, { useEffect, useId, useState } from "react";
import { STORE_KEYS } from "../../config/tokens.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import {
  MAX_LAYOUT_BYTES,
  readLayoutLibrary,
  saveLayoutVersion,
  mergeLayoutLibraries,
  parseLayoutLibrary,
} from "../../utils/layoutLibrary.js";
import { randomUuid } from "../../utils/randomId.js";
import { Button, Field, InlineAlert, Skeleton } from "../common/index.js";

// Explicit draft-only file export is a portable backup. Never feeds production template IDs.
// Failures are inline alerts; success notes are role="status" lines.
export function LayoutLibrary({ elements, onLoad }) {
  const [lib, L] = useState(null),
    [selected, S] = useState(""),
    [version, V] = useState(0),
    [name, N] = useState(""),
    [busy, B] = useState(false),
    [status, Status] = useState({ tone: "ok", text: "" });
  const M = (text, tone = "ok") => Status({ text, tone });
  const saveReasonId = useId(),
    cloneReasonId = useId();
  const read = async () => {
    const r = await storeLoadChecked(STORE_KEYS.layoutDrafts);
    if (!r.ok) throw Error(r.error);
    return readLayoutLibrary(r.value);
  };
  useEffect(() => {
    let alive = true;
    read()
      .then((x) => {
        if (alive) L(x);
      })
      .catch((e) => {
        if (alive) M(e.message, "error");
      });
    return () => {
      alive = false;
    };
  }, []);
  const chosen = lib?.designs.find((x) => x.id === selected);
  const choose = (id) => {
    const d = lib?.designs.find((x) => x.id === id);
    S(id);
    V(d?.versions.length ?? 0);
    N(d?.name ?? "");
  };
  const transact = async (fn) => {
    if (busy || !lib) return;
    B(true);
    M("");
    try {
      await fn(await read());
    } catch (e) {
      M(e.message || "Draft library operation failed.", "error");
    } finally {
      B(false);
    }
  };
  const persist = async (next) => {
    const r = await storeSave(STORE_KEYS.layoutDrafts, next);
    if (!r.ok) throw Error(r.error || "Draft could not be saved.");
    L(next);
  };
  const save = (asNew) =>
    transact(async (disk) => {
      const id = asNew ? "draft-" + randomUuid() : selected;
      const typed = name.trim();
      // Saving a new version keeps the saved name. A typed rename needs Save as new / clone.
      const renamed = !asNew && typed !== "" && typed !== chosen?.name;
      const next = saveLayoutVersion(disk, {
        id,
        name: asNew ? typed : chosen?.name,
        elements,
        expectedVersion: asNew ? 0 : (chosen?.versions.length ?? 0),
      });
      await persist(next);
      const d = next.designs.find((x) => x.id === id);
      S(id);
      V(d.versions.length);
      N(d.name);
      M(
        renamed
          ? "Draft version saved locally. The typed name was not applied; use Save as new / clone to rename."
          : "Draft version saved locally."
      );
    });
  const exportFile = () =>
    transact(async (disk) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(disk)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "babin-layout-drafts.json";
      try {
        a.click();
        M("Draft library exported. Not a production print file.");
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });
  const importFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    transact(async (disk) => {
      if (file.size > MAX_LAYOUT_BYTES) throw Error("Draft library is too large.");
      const next = mergeLayoutLibraries(disk, parseLayoutLibrary(await file.text()));
      await persist(next);
      S("");
      V(0);
      N("");
      M("Draft library imported without replacing conflicting history.");
    });
  };
  const saveDisabled = !chosen || busy;
  const cloneDisabled = !lib || busy || !name.trim();
  // Typing a different name on a saved design does not rename it; say so next to the field.
  const renameHint =
    chosen && name.trim() !== "" && name.trim() !== chosen.name
      ? "Renaming needs Save as new / clone. Save new version keeps the saved name."
      : "";
  return (
    <div className="prod-stack prod-rule">
      <h4 className="ui-card-title">Reusable design drafts</h4>
      <div className="prod-row">
        <Button
          variant="primary"
          tall
          disabled={saveDisabled}
          aria-describedby={saveReasonId}
          onClick={() => save(false)}
        >
          Save new version
        </Button>
        <Button
          variant="secondary"
          disabled={!chosen || busy}
          onClick={() => {
            const v = chosen.versions.find((v) => v.version === version);
            if (v) {
              onLoad(v.elements);
              M("Saved version loaded into editor.");
            }
          }}
        >
          Load selected version
        </Button>
        <Button
          variant="secondary"
          disabled={cloneDisabled}
          aria-describedby={cloneReasonId}
          onClick={() => save(true)}
        >
          Save as new / clone
        </Button>
      </div>
      <p id={saveReasonId} className="prod-reason">
        {saveDisabled && !busy ? "Choose a saved design to add a version to it." : ""}
      </p>
      <p id={cloneReasonId} className="prod-reason">
        {cloneDisabled && !busy && lib ? "Name the design to save a clone of it." : ""}
      </p>
      <div className="prod-fields">
        <Field label="Saved design">
          <select
            aria-label="Saved design"
            className="ui-select"
            value={selected}
            onChange={(e) => choose(e.target.value)}
            disabled={!lib || busy}
          >
            <option value="">New design</option>
            {lib?.designs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
        {chosen && (
          <Field label="Saved version">
            <select
              aria-label="Saved version"
              className="ui-select"
              value={version}
              onChange={(e) => V(Number(e.target.value))}
              disabled={busy}
            >
              {chosen.versions.map((v) => (
                <option key={v.version} value={v.version}>
                  Version {v.version}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Design name" help={renameHint || undefined}>
          <input
            aria-label="Design name"
            className="ui-input"
            value={name}
            maxLength={80}
            disabled={!lib || busy}
            onChange={(e) => N(e.target.value)}
          />
        </Field>
      </div>
      <p className="prod-note">
        Local, versioned 70 × 30 mm designs. Export JSON for backup or transfer; not a printable template. Legacy
        presets remain unchanged.
      </p>
      <details className="ui-card prod-backup">
        <summary>Backup and transfer</summary>
        <div className="prod-stack ui-card-body">
          <div className="prod-row">
            <Button variant="secondary" disabled={!lib || busy} onClick={exportFile}>
              Export draft library
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={async () => {
                B(true);
                try {
                  const next = await read();
                  L(next);
                  // Keep the selection and typed name unless the selected design is gone.
                  if (selected && !next.designs.some((d) => d.id === selected)) {
                    S("");
                    V(0);
                    N("");
                  }
                  M("Library reloaded.");
                } catch (e) {
                  L(null);
                  M(e.message, "error");
                } finally {
                  B(false);
                }
              }}
            >
              Reload library
            </Button>
          </div>
          <Field label="Import draft library">
            <input
              className="prod-file"
              type="file"
              accept=".json,application/json"
              disabled={!lib || busy}
              onChange={importFile}
            />
          </Field>
        </div>
      </details>
      {status.text &&
        (status.tone === "error" ? (
          <InlineAlert>{status.text}</InlineAlert>
        ) : (
          <p className="prod-note" role="status">
            {status.text}
          </p>
        ))}
      {!lib && !status.text && <Skeleton height={44} />}
    </div>
  );
}
