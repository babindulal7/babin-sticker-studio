// Job stage to a status tone and a sentence-case word (DESIGN_PLAN D3 task 9, E1 contract).
// Pure: no React, no storage. The stage names are the ones src/utils/jobHistory.js writes.
// The screen shows the tone as an icon + word + colour (StatusChip), never colour alone.

const STAGE_TONES = {
  draft: { tone: "gray", label: "Draft" },
  ready: { tone: "blue", label: "Ready" },
  exported: { tone: "blue", label: "Exported" },
  "partly printed": { tone: "orange", label: "Partly printed" },
  "print submitted": { tone: "amber", label: "Waiting for result" },
  "needs reprint": { tone: "red", label: "Needs reprint" },
  printed: { tone: "green", label: "Printed" },
  cut: { tone: "green", label: "Cut" },
  verified: { tone: "green", label: "Verified" },
  applied: { tone: "green", label: "Applied" },
};

/**
 * @param {string} stage a stage name from the job history
 * @returns {{ tone: "gray"|"blue"|"green"|"amber"|"orange"|"red"|"dim", label: string }}
 */
export function jobStageTone(stage) {
  const known = Object.prototype.hasOwnProperty.call(STAGE_TONES, stage) ? STAGE_TONES[stage] : null;
  if (known) return { ...known };
  const text = typeof stage === "string" && stage.trim() ? stage.trim() : "draft";
  const label = text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  return { tone: "gray", label };
}

export default jobStageTone;
