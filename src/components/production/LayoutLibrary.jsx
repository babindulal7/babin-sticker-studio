import React, { useEffect, useState } from "react";
import { STORE_KEYS } from "../../config/tokens.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import {
  MAX_LAYOUT_BYTES,
  readLayoutLibrary,
  saveLayoutVersion,
  mergeLayoutLibraries,
  parseLayoutLibrary,
} from "../../utils/layoutLibrary.js";
const control = { minHeight: 44, display: "block", width: "100%", boxSizing: "border-box" };
const button = { minHeight: 44, padding: "8px 12px" };
// Explicit draft-only file export is a portable backup. Never feeds production template IDs.
export function LayoutLibrary({ elements, onLoad }) {
  const [lib, L] = useState(null),
    [selected, S] = useState(""),
    [version, V] = useState(0),
    [name, N] = useState(""),
    [busy, B] = useState(false),
    [status, M] = useState("");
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
        if (alive) M(e.message);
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
      M(e.message || "Draft library operation failed.");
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
      const id = asNew ? "draft-" + crypto.randomUUID() : selected;
      const next = saveLayoutVersion(disk, {
        id,
        name: asNew ? name.trim() : chosen?.name,
        elements,
        expectedVersion: asNew ? 0 : (chosen?.versions.length ?? 0),
      });
      await persist(next);
      const d = next.designs.find((x) => x.id === id);
      S(id);
      V(d.versions.length);
      N(d.name);
      M("Draft version saved locally.");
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
  return (
    <div style={{ borderTop: "1px solid #888", marginTop: 12, paddingTop: 12 }}>
      <h3>Reusable design drafts</h3>
      <p>
        Local, versioned 70 × 30 mm designs. Export JSON for backup or transfer; not a printable template. Legacy
        presets remain unchanged.
      </p>
      <label>
        Saved design
        <select
          aria-label="Saved design"
          style={control}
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
      </label>
      {chosen && (
        <label>
          Saved version
          <select
            aria-label="Saved version"
            style={control}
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
        </label>
      )}
      <label>
        Design name
        <input
          aria-label="Design name"
          style={control}
          value={name}
          maxLength={80}
          disabled={!lib || busy}
          onChange={(e) => N(e.target.value)}
        />
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button
          style={button}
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
        </button>
        <button style={button} disabled={!chosen || busy} onClick={() => save(false)}>
          Save new version
        </button>
        <button style={button} disabled={!lib || busy || !name.trim()} onClick={() => save(true)}>
          Save as new / clone
        </button>
        <button style={button} disabled={!lib || busy} onClick={exportFile}>
          Export draft library
        </button>
        <button
          style={button}
          disabled={busy}
          onClick={async () => {
            B(true);
            try {
              L(await read());
              S("");
              V(0);
              N("");
              M("Library reloaded.");
            } catch (e) {
              L(null);
              M(e.message);
            } finally {
              B(false);
            }
          }}
        >
          Reload library
        </button>
      </div>
      <label>
        Import draft library
        <input
          style={control}
          type="file"
          accept=".json,application/json"
          disabled={!lib || busy}
          onChange={importFile}
        />
      </label>
      <p role="status">{status || (!lib ? "Loading local library…" : "")}</p>
    </div>
  );
}
