// ST-11: the print and cut history for the screens. Reads the saved events and records new ones through
// recordInSavedHistory. Writes run one after another, so two writes from this screen never overwrite each other.
import { useCallback, useEffect, useRef, useState } from "react";
import { STORE_KEYS } from "../../config/tokens.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import { HISTORY_READ_FAILED, recordInSavedHistory, savedHistoryProblem } from "../../utils/jobHistoryActions.js";
import { JOB_HISTORY_VERSION, deriveHistory, normalizeHistory, storedEvents } from "../../utils/jobHistory.js";

export const JOB_HISTORY_EVENT = "babin-job-history-changed";

/** Tells the open screens that the saved job history changed. */
export function announceJobHistoryChange() {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  try {
    window.dispatchEvent(new Event(JOB_HISTORY_EVENT));
  } catch {
    /* the screens read the history again when they next load */
  }
}

// The state the screens show, folded from the saved events. A history that cannot be read stops recording.
function stateFrom(saved) {
  if (!saved?.ok) {
    return {
      status: "error",
      error: saved?.error || HISTORY_READ_FAILED,
      events: [],
      view: null,
      skipped: 0,
    };
  }
  const problem = savedHistoryProblem(saved.value);
  if (problem) return { status: "error", error: problem, events: [], view: null, skipped: 0 };
  const events = storedEvents(saved.value?.events);
  return {
    status: "ready",
    error: null,
    events,
    view: deriveHistory(events),
    skipped: normalizeHistory({ events }).skipped,
  };
}

/**
 * The saved job history, and recordAll(makeDrafts) to add to it. makeDrafts(view, events) returns the events to add,
 * or { errors }. recordAll resolves to { ok, ids, errors, result, events }.
 */
export function useJobHistory() {
  const [state, setState] = useState({
    status: "loading",
    error: null,
    events: [],
    view: null,
    skipped: 0,
  });
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    let live = true;
    const read = async () => {
      let next;
      try {
        next = stateFrom(await storeLoadChecked(STORE_KEYS.jobHistory));
      } catch {
        next = stateFrom({ ok: false, error: HISTORY_READ_FAILED });
      }
      if (live) setState(next);
    };
    read();
    window.addEventListener(JOB_HISTORY_EVENT, read);
    return () => {
      live = false;
      window.removeEventListener(JOB_HISTORY_EVENT, read);
    };
  }, []);

  const recordAll = useCallback((makeDrafts) => {
    const task = queue.current.then(async () => {
      try {
        const done = await recordInSavedHistory(
          {
            load: () => storeLoadChecked(STORE_KEYS.jobHistory),
            save: (data) => storeSave(STORE_KEYS.jobHistory, data),
          },
          makeDrafts
        );
        if (done.ok && done.ids.length > 0) {
          setState(stateFrom({ ok: true, value: { version: JOB_HISTORY_VERSION, events: done.events } }));
          announceJobHistoryChange();
        }
        return done;
      } catch (err) {
        return {
          ok: false,
          ids: [],
          errors: [`The job history could not be recorded: ${err?.message || err}`],
          result: null,
          events: null,
        };
      }
    });
    queue.current = task.catch(() => {});
    return task;
  }, []);

  return { ...state, recordAll };
}
