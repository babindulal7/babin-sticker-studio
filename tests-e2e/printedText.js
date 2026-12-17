// Checks the cut-short report: each cut line is named with the text it prints and its full value. What prints is the start
// of the value, shorter than the value, with the ellipsis when the label draws one. Shared by the browser specs.
import { expect } from "@playwright/test";

// The report reads: Cut short on this label: "printed" (value "full"), nothing (value "full"). Shorten the value, ...
// A value may hold quotes, so an entry ends at the closing quote that is followed by the close of its "(value" part.
const ENTRY = /(?:"(.*?)"|nothing) \(value "(.*?)"\)(?=, |\. Shorten)/g;

export async function expectPrintedStarts(page, testId = "shortened-report") {
  // The label marks a cut line just before the report names it, so wait for the report before reading it once.
  await expect(page.getByTestId(testId)).toContainText('(value "');
  const report = await page.getByTestId(testId).innerText();
  const cut = [...report.matchAll(ENTRY)];
  // Every entry must be matched: an entry the pattern misses would otherwise pass without being checked.
  expect(cut.length, report).toBeGreaterThan(0);
  expect(cut.length, report).toBe(report.split('(value "').length - 1);
  // Some text must print beyond the ellipsis, so the check is not met by a report of ellipses alone.
  expect(
    cut.some(([, printed = ""]) => printed.replace(/…$/, "").length > 0),
    report
  ).toBe(true);
  for (const [, printed = "", full] of cut) {
    const core = printed.replace(/…$/, "");
    expect(full.startsWith(core), report).toBe(true);
    expect(core.length, report).toBeLessThan(full.length);
  }
  return cut;
}
