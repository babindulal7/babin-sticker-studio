import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { STORE_KEYS, layoutTemplate } from "../../config/tokens.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import {
  archiveStyle,
  createStyle,
  currentStyleVersion,
  duplicateStyle,
  findStyles,
  latestStyleVersion,
  newStyleId,
  publishStyleVersion,
  readStyleLibrary,
  restoreStyle,
  saveStyleDraft,
  setDefaultStyle,
  setStyleFavorite,
  styleRefOf,
  styleUpdatedAt,
} from "../../utils/styleTemplates.js";
import { Button, Field, InlineAlert } from "../common/index.js";
import { STICKER_THEMES } from "../sticker/StickerRender.jsx";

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

/**
 * ST-C07: the boxes of a style's small preview. Each label size is drawn to scale against the others, side by
 * side, fitted into a width x height box. At most `max` sizes are drawn; `more` counts the rest.
 */
export function styleThumbnailBoxes(sizes, { width = 64, height = 36, gap = 3, max = 4 } = {}) {
  const dims = sizes
    .map((id) => layoutTemplate(id))
    .filter(Boolean)
    .slice(0, max)
    .map((t) => ({ w: t.w, h: t.h, round: t.shape === "circle" || t.shape === "oval" }));
  if (!dims.length) return { boxes: [], more: 0 };
  const totalW = dims.reduce((a, d) => a + d.w, 0);
  const maxH = Math.max(...dims.map((d) => d.h));
  const k = Math.min((width - gap * (dims.length - 1)) / totalW, height / maxH);
  let x = 0;
  const boxes = dims.map((d) => {
    const w = d.w * k;
    const h = d.h * k;
    const box = { x, y: (height - h) / 2, w, h, round: d.round };
    x += w + gap;
    return box;
  });
  return { boxes, more: Math.max(0, sizes.length - dims.length) };
}

function StyleThumbnail({ design }) {
  const { boxes, more } = styleThumbnailBoxes(design.sizes);
  const theme = STICKER_THEMES[design.options.theme] ?? STICKER_THEMES.light;
  return (
    <span className="dsg-style-thumb" aria-hidden="true">
      <svg width="64" height="36" viewBox="0 0 64 36" focusable="false">
        {boxes.map((b, i) =>
          b.round ? (
            <ellipse
              key={i}
              cx={b.x + b.w / 2}
              cy={b.y + b.h / 2}
              rx={Math.max(0.5, b.w / 2 - 0.5)}
              ry={Math.max(0.5, b.h / 2 - 0.5)}
              fill={theme.bg}
              stroke={theme.border}
              strokeWidth="1"
            />
          ) : (
            <rect
              key={i}
              x={b.x + 0.5}
              y={b.y + 0.5}
              width={Math.max(1, b.w - 1)}
              height={Math.max(1, b.h - 1)}
              rx="1.5"
              fill={theme.bg}
              stroke={theme.border}
              strokeWidth="1"
            />
          )
        )}
      </svg>
      {more > 0 && <span className="dsg-style-thumb-more">+{more}</span>}
    </span>
  );
}

const dateOf = (iso) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";

function versionLabel(style, v) {
  const state = v.publishedAt ? (style.current === v.version ? "published, current" : "published") : "draft";
  return `Version ${v.version} (${state})`;
}

/**
 * ST-C10: saved label styles. Save the Designer's sizes and look as a named style, publish a version to make
 * it the one in use, archive, restore and duplicate. Using a published version marks the labels queued
 * from it with the style and version, so the job records which design it printed.
 */
export function StyleLibraryPanel({
  design,
  onUse,
  applied = null,
  appliedMatches = false,
  onLibrary = null,
  onReadError = null,
}) {
  const [lib, setLib] = useState(null);
  const [selected, setSelected] = useState("");
  const [version, setVersion] = useState(0);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ tone: "ok", text: "" });
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const nameId = useId();
  const say = (text, tone = "ok") => setStatus({ text, tone });

  const read = async () => {
    const r = await storeLoadChecked(STORE_KEYS.styleTemplates);
    if (!r.ok) throw Error(r.error || "Saved styles could not be read.");
    return readStyleLibrary(r.value);
  };
  const onReadErrorRef = useRef(onReadError);
  useEffect(() => {
    let alive = true;
    read()
      .then((x) => {
        if (!alive) return;
        setLib(x);
        // The default style starts chosen in the list. Nothing is applied until "Use this version".
        const d = x.styles.find((st) => st.id === x.defaultStyleId);
        if (d) {
          setSelected(d.id);
          setVersion((currentStyleVersion(d) ?? latestStyleVersion(d))?.version ?? 0);
        }
      })
      .catch((e) => {
        if (!alive) return;
        say(e.message, "error");
        onReadErrorRef.current?.();
      });
    return () => {
      alive = false;
    };
  }, []);

  // The Quick panel offers the same styles, so it is told about every change made here.
  useEffect(() => {
    if (lib) onLibrary?.(lib);
  }, [lib, onLibrary]);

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

  const toggleFavorite = () =>
    transact(async (disk) => ({
      next: setStyleFavorite(disk, { id: chosen.id, favorite: !chosen.favorite }),
      select: chosen.id,
      pick: version,
      message: chosen.favorite ? "Taken off your favourites." : "Added to your favourites. Favourites come first.",
    }));
  const toggleDefault = () =>
    transact(async (disk) => {
      const isDefault = disk.defaultStyleId === chosen.id;
      return {
        next: setDefaultStyle(disk, { id: isDefault ? null : chosen.id }),
        select: chosen.id,
        pick: version,
        message: isDefault
          ? "No style is the default now."
          : `${chosen.name} is the default. It starts chosen here; it is used only when you press Use this version.`,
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

  const found = useMemo(
    () => (lib ? findStyles(lib, { query, includeArchived: showArchived }) : []),
    [lib, query, showArchived]
  );
  const archivedCount = lib?.styles.filter((s) => s.archivedAt).length ?? 0;
  const isCurrent = chosen && chosen.current === version;
  const isDefault = Boolean(chosen && lib?.defaultStyleId === chosen.id);

  return (
    <div className="dsg-stack">
      <p className="ui-help">
        Save these sizes and this look under a name. Publish a version to make it the one in use. Old jobs keep the
        version they printed with.
      </p>
      {lib && lib.styles.length > 0 && (
        <>
          <div className="ui-search">
            <Search size={16} aria-hidden="true" focusable="false" />
            <input
              className="ui-input"
              type="search"
              aria-label="Find a saved style"
              placeholder="Name, size such as 50x25, colour or code"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="ui-search-clear"
                aria-label="Clear the search"
                onClick={() => setQuery("")}
              >
                <X size={16} aria-hidden="true" focusable="false" />
              </button>
            )}
          </div>
          {archivedCount > 0 && (
            <label className="ui-check">
              <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
              Show archived styles ({archivedCount})
            </label>
          )}
          <div className="dsg-stack" role="group" aria-label="Saved styles found" data-testid="style-finder">
            {found.length === 0 && <p className="ui-help">No saved style matches that search.</p>}
            {found.map((st) => {
              const v = currentStyleVersion(st) ?? latestStyleVersion(st);
              const marks = [
                lib.defaultStyleId === st.id ? "Default" : null,
                st.favorite ? "Favourite" : null,
                st.archivedAt ? "Archived" : null,
              ].filter(Boolean);
              return (
                <button
                  key={st.id}
                  type="button"
                  className="ui-choice"
                  aria-pressed={selected === st.id}
                  disabled={busy}
                  onClick={() => choose(st.id)}
                >
                  <StyleThumbnail design={v.design} />
                  <span>
                    {st.name}
                    {marks.length > 0 && ` · ${marks.join(" · ")}`}
                    <span className="ui-choice-sub">
                      {describeStyleDesign(v.design)}
                      {st.current ? ` · version ${st.current}` : " · no published version"} · updated{" "}
                      {dateOf(styleUpdatedAt(st))}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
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
            <Button variant="secondary" disabled={busy} onClick={toggleFavorite}>
              {chosen.favorite ? "Remove from favourites" : "Add to favourites"}
            </Button>
            {(isDefault || (!chosen.archivedAt && chosen.current != null)) && (
              <Button variant="secondary" disabled={busy} onClick={toggleDefault}>
                {isDefault ? "Stop using as default" : "Make default"}
              </Button>
            )}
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
