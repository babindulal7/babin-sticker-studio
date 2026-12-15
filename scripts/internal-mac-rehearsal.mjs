// Synthetic launcher orchestration only. Real platform adapters and live activation are not enabled.
import { changeSelection } from "./internal-mac-selection.mjs";
import { createOfflineProfileBackup } from "./internal-mac-profile-backup.mjs";

export async function rehearseInternalUpdate({
  directory,
  sourceDir,
  destinationParent,
  expectedCurrent,
  candidate,
  verifyCandidate,
  verifyOffline,
  launchSynthetic,
} = {}) {
  if (typeof verifyCandidate !== "function" || typeof verifyOffline !== "function") {
    throw new Error("Independent acceptance and offline checks are required.");
  }
  if (typeof launchSynthetic !== "function") throw new Error("Synthetic launch adapter required.");
  if ((await verifyCandidate(candidate)) !== true) throw new Error("Candidate acceptance failed.");
  if ((await verifyOffline()) !== true) throw new Error("Application is not offline.");
  const backup = await createOfflineProfileBackup({
    sourceDir,
    destinationParent,
    offlineConfirmed: true,
  });
  if ((await verifyOffline()) !== true) throw new Error("Application restarted during backup.");
  if ((await verifyCandidate(candidate)) !== true) throw new Error("Candidate no longer accepted.");
  const selection = await changeSelection({
    directory,
    expectedCurrent,
    candidate,
    acceptedSha: candidate,
  });
  // Do not automatically restore or roll back after a failed launch: it may have written new data.
  // A separate, verified offline rollback decision is required.
  try {
    if ((await launchSynthetic(selection.current)) === true) return { ok: true, selection, backup };
  } catch {
    // Retain the backup and selection for explicit offline recovery.
  }
  return { ok: false, reason: "launch-unconfirmed", selection, backup };
}
