// ST-11 for Print Now: the history context for one direct print. Print Now has no queue of its own, so its queue is the
// one line the designer sent. The context is built the way the Print page builds its own, so a Print Now label is
// counted in the job history by the same rules.
import { labelKeysOfPlan } from "./jobHistory.js";
import { bundleGeometryHash, sha256Hex } from "./jobBundle.js";

/**
 * The context that printDrafts and printEndDrafts need for a Print Now plan. Returns { ok: true, ctx } or
 * { ok: false, error }. The printer profile is the one the print uses, so a calibration change is a new revision.
 */
export function directPrintContext({ plan, queue = [], settings = null, printerProfile = null }) {
  if (!plan?.ok) return { ok: false, error: "This print has problems to fix before it can be recorded." };
  const keysInfo = labelKeysOfPlan(plan);
  if (!keysInfo.ok) return { ok: false, error: keysInfo.errors[0] };
  const geometryHash = bundleGeometryHash(plan, { cutterOn: false, corner: null, profile: null });
  if (!geometryHash) return { ok: false, error: "The print geometry could not be recorded." };
  return {
    ok: true,
    ctx: {
      plan,
      geometryHash,
      settingsHash: sha256Hex(JSON.stringify(settings ?? {})),
      queue,
      cutter: false,
      parentJobId: null,
      profiles: {
        printer: printerProfile
          ? {
              id: printerProfile.id ?? null,
              name: printerProfile.name ?? null,
              version: printerProfile.version ?? null,
            }
          : null,
        cutter: null,
      },
      keys: keysInfo.keys,
      allowLocalRepeat: true,
    },
  };
}
