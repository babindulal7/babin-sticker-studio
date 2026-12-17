import { useCallback, useEffect, useRef, useState } from "react";
import { EMPTY_HISTORY, changeKind, recordChange, redoStep, undoStep } from "../utils/designHistory.js";

// Changes of one kind that are closer together than this are one undo step, so a drag or a held arrow key is undone at
// once.
const MERGE_MS = 500;

/**
 * Undo and redo for the design a form holds. The form says what it holds with `snapshot`; every change of it is a step.
 * @param {Object} options
 * @param {string} options.scope whose design it is. A new scope starts a new history, so undo never brings one product's
 *   design to another. It must change in the same render as the snapshot of the new design.
 * @param {object} options.snapshot the design now. It must be plain data.
 * @param {(snapshot: object) => void} options.onRestore puts a snapshot back into the form
 */
export function useDesignHistory({ scope, snapshot, onRestore }) {
  const [history, setHistory] = useState(EMPTY_HISTORY);
  const signature = JSON.stringify(snapshot);
  // The design last seen, and when and how it last changed.
  const seen = useRef({ scope, signature, snapshot, at: 0, kind: "" });
  // The signature undo or redo is putting back: that change is not a new step.
  const restoring = useRef(null);

  useEffect(() => {
    const last = seen.current;
    if (last.scope !== scope) {
      seen.current = { scope, signature, snapshot, at: 0, kind: "" };
      restoring.current = null;
      setHistory(EMPTY_HISTORY);
      return;
    }
    if (last.signature === signature) return;
    if (restoring.current === signature) {
      restoring.current = null;
      seen.current = { scope, signature, snapshot, at: 0, kind: "" };
      return;
    }
    restoring.current = null;
    const now = Date.now();
    const kind = changeKind(last.snapshot, snapshot);
    seen.current = { scope, signature, snapshot, at: now, kind };
    const merge = kind === last.kind && now - last.at < MERGE_MS;
    setHistory((h) => recordChange(h, last.snapshot, { merge, present: snapshot }));
    // The signature stands for the snapshot, which is a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, signature]);

  const move = useCallback(
    (step) => {
      const result = step(history, seen.current.snapshot);
      if (!result) return;
      restoring.current = JSON.stringify(result.snapshot);
      setHistory(result.history);
      onRestore(result.snapshot);
    },
    [history, onRestore]
  );

  return {
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: () => move(undoStep),
    redo: () => move(redoStep),
  };
}
