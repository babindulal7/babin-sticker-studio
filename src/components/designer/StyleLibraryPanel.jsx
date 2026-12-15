import React, { useEffect, useId, useState } from "react";
import { STORE_KEYS, layoutTemplate } from "../../config/tokens.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import {
  archiveStyle,
  createStyle,
  currentStyleVersion,
  duplicateStyle,
  latestStyleVersion,
  newStyleId,
  publishStyleVersion,
  readStyleLibrary,
  restoreStyle,
  saveStyleDraft,
  styleRefOf,
} from "../../utils/styleTemplates.js";
import { Button, Field, InlineAlert } from "../common/index.js";

const sizeList = (sizes) =>
  sizes
    .map((id) => {
      const t = layoutTemplate(id);
      return t ? `${t.w} × ${t.h} mm` : id;
    })
    .join(", ");

const COLOUR = { light: "white", dark: "black", warning: "yellow" };
const CODE = { qr: "QR code", barcode: "barcode", none: "no code" };

/** One line that says what a saved design looks like. */
export function describeStyleDesign(design) {
  const o = design.options;
  return `${sizeList(design.sizes)}; ${COLOUR[o.theme] ?? o.theme}, ${CODE[o.codeType] ?? o.codeType}`;
}

function versionLabel(style, v) {
  const state = v.publishedAt ? (style.current === v.version ? "published, current" : "published") : "draft";
  return `Version ${v.version} (${state})`;
}

/**
 * ST-C10: saved label styles. Save the Designer's sizes and look as a named style, publish a version to make
 * it the one in use, archive, restore and duplicate. Using a published version marks the labels queued
 * from it with the style and version, so the job records which design it printed.
 */
export function StyleLibraryPanel({ design, onUse, applied = null, appliedMatches = false }) {
  const [lib, setLib] = useState(null);
  const [selected, setSelected] = useState("");
  const [version, setVersion] = useState(0);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ tone: "ok", text: "" });
  const nameId = useId();
  const say = (text, tone = "ok") => setStatus({ text, tone });

  const read = async () => {
    const r = await storeLoadChecked(STORE_KEYS.styleTemplates);
    if (!r.ok) throw Error(r.error || "Saved styles could not be read.");
    return readStyleLibrary(r.value);
  };
  useEffect(() => {
    let alive = true;
    read()
      .then((x) => alive && setLib(x))
      .catch((e) => alive && say(e.message, "error"));
    return () => {
      alive = false;
    };
  }, []);

  const chosen = lib?.styles.find((s) => s.id === selected) ?? null;
  const chosenVersion = chosen?.versions.find((v) => v.version === version) ?? null;
  const choose = (id, pick = null) => {
    setSelected(id);
    const style = lib?.styles.find((s) => s.id === id);
    setVersion(pick ?? (currentStyleVersion(style) ?? latestStyleVersion(style))?.version ?? 0);
  };

  // Every change reads the saved copy first, so a second window's save is never written over.
  const transact = async (fn) => {
    if (busy) return;
    setBusy(true);
    say("");
    try {
      const disk = await read();
      const { next, select, pick, message } = await fn(disk);
      const r = await storeSave(STORE_KEYS.styleTemplates, next);
      if (r?.ok === false) throw Error(r.error || "The style could not be saved.");
      setLib(next);
      if (select) {
        setSelected(select);
        setVersion(pick);
      }
      say(message);
    } catch (e) {
      say(e.message || "The style could not be saved.", "error");
    } finally {
      setBusy(false);
    }
  };

  const createNew = () =>
    transact(async (disk) => {
      const id = newStyleId();
      const next = createStyle(disk, { id, name: newName.trim(), design });
      setNewName("");
      return { next, select: id, pick: 1, message: "Style saved as version 1, a draft. Publish it to use it." };
    });
  const saveVersion = () =>
    transact(async (disk) => {
      const next = saveStyleDraft(disk, { id: chosen.id, design, expectedVersion: chosen.versions.length });
      const n = chosen.versions.length + 1;
      return {
        next,
        select: chosen.id,
        pick: n,
        message: `Version ${n} saved as a draft. The current version is unchanged.`,
      };
    });
  const publish = () =>
    transact(async (disk) => {
      const next = publishStyleVersion(disk, { id: chosen.id, version });
      const verb = chosenVersion?.publishedAt
        ? "is the current version again"
        : "is published and is now the current version";
      return { next, select: chosen.id, pick: version, message: `Version ${version} ${verb}.` };
    });
  const archive = () =>
    transact(async (disk) => ({
      next: archiveStyle(disk, { id: chosen.id }),
      select: chosen.id,
      pick: version,
      message: "Style archived. It keeps all its versions and can be restored.",
    }));
  const restore = () =>
    transact(async (disk) => ({
      next: restoreStyle(disk, { id: chosen.id }),
      select: chosen.id,
      pick: version,
      message: "Style restored.",
    }));
  const duplicate = () =>
    transact(async (disk) => {
      const id = newStyleId();
      const base = `${chosen.name} copy`;
      let name = base;
      for (let n = 2; disk.styles.some((s) => s.name.toLowerCase() === name.toLowerCase()); n++) name = `${base} ${n}`;
      const next = duplicateStyle(disk, { id: chosen.id, version, newId: id, name: name.slice(0, 60) });
      return {
        next,
        select: id,
        pick: 1,
        message: `Saved "${name.slice(0, 60)}" from version ${version}, as a draft.`,
      };
    });

  const use = () => {
    if (!chosen || !chosenVersion) return;
    const ref = chosenVersion.publishedAt ? styleRefOf(chosen, chosenVersion) : null;
    onUse?.(chosenVersion.design, ref);
    say(
      ref
        ? `Using ${chosen.name}, version ${chosenVersion.version}.`
        : `Trying draft version ${chosenVersion.version}. Labels queued from a draft are not marked with the style.`
    );
  };

  const active = lib?.styles.filter((s) => !s.archivedAt) ?? [];
  const archived = lib?.styles.filter((s) => s.archivedAt) ?? [];
  const isCurrent = chosen && chosen.current === version;

  return (
    <div className="dsg-stack">
      <p className="ui-help">
        Save these sizes and this look under a name. Publish a version to make it the one in use. Old jobs keep the
        version they printed with.
      </p>
      {lib && (
        <Field label="Saved style">
          <select
            aria-label="Saved style"
            className="ui-select"
            value={selected}
            disabled={busy}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Choose a style</option>
            {active.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.current ? ` (version ${s.current})` : " (no published version)"}
              </option>
            ))}
            {archived.length > 0 && (
              <optgroup label="Archived">
                {archived.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (archived)
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </Field>
      )}
      {chosen && (
        <>
          <Field label="Version">
            <select
              aria-label="Style version"
              className="ui-select"
              value={version}
              disabled={busy}
              onChange={(e) => setVersion(Number(e.target.value))}
            >
              {[...chosen.versions].reverse().map((v) => (
                <option key={v.version} value={v.version}>
                  {versionLabel(chosen, v)}
                </option>
              ))}
            </select>
          </Field>
          {chosenVersion && <p className="ui-help">{describeStyleDesign(chosenVersion.design)}</p>}
          <div className="dsg-row">
            <Button variant="secondary" disabled={busy || !chosenVersion || Boolean(chosen.archivedAt)} onClick={use}>
              {chosenVersion?.publishedAt ? "Use this version" : "Try this draft"}
            </Button>
            {!chosen.archivedAt && !isCurrent && (
              <Button variant="secondary" disabled={busy || !chosenVersion} onClick={publish}>
                {chosenVersion?.publishedAt ? "Make current" : "Publish"}
              </Button>
            )}
            {!chosen.archivedAt && (
              <Button variant="secondary" disabled={busy} onClick={saveVersion}>
                Save design as new version
              </Button>
            )}
            <Button variant="secondary" disabled={busy || !chosenVersion} onClick={duplicate}>
              Duplicate
            </Button>
            {chosen.archivedAt ? (
              <Button variant="secondary" disabled={busy} onClick={restore}>
                Restore
              </Button>
            ) : (
              <Button variant="secondary" disabled={busy} onClick={archive}>
                Archive
              </Button>
            )}
          </div>
        </>
      )}
      {lib && (
        <div className="dsg-row">
          <Field label="New style name">
            <input
              id={nameId}
              className="ui-input"
              value={newName}
              maxLength={60}
              disabled={busy}
              onChange={(e) => setNewName(e.target.value)}
            />
          </Field>
          <Button variant="secondary" disabled={busy || !newName.trim()} onClick={createNew}>
            Save design as new style
          </Button>
        </div>
      )}
      {applied &&
        (appliedMatches ? (
          <p className="ui-help" role="status">
            Labels you queue now are marked with {applied.name}, version {applied.version}.
          </p>
        ) : (
          <p className="ui-help" role="status">
            The design was changed after choosing {applied.name}, so new labels are not marked with it.
          </p>
        ))}
      {status.text &&
        (status.tone === "error" ? (
          <InlineAlert>{status.text}</InlineAlert>
        ) : (
          <p className="ui-help" role="status">
            {status.text}
          </p>
        ))}
    </div>
  );
}
