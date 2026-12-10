import { describe, it, expect } from "vitest";
import {
  normalizeScan,
  parseManifest,
  createScanSession,
  recordScan,
  recordUnreadable,
  markFailed,
  undoLastScan,
  clearSku,
  resetScans,
  sessionRows,
  sessionSummary,
  reprintList,
  sessionReportCsv,
  sessionReportText,
} from "../src/utils/scanSession.js";

const AT = "2026-12-09T10:00:00.000Z";
const manifest = {
  jobId: "J-20261209-093012-ab12",
  expected: [
    { sku: "CAM-FX3-01", templateId: "t3", count: 1 },
    { sku: "LNS-SIG-2470-01", templateId: "t2x", count: 1 },
    { sku: "KIT_001", templateId: "t4", count: 2 }, // intentional copies
  ],
};

function scanAll(session, reads) {
  let s = session;
  const results = [];
  for (const r of reads) {
    const out = recordScan(s, r, { at: AT });
    s = out.session;
    results.push(out.scan);
  }
  return { session: s, results };
}

describe("names that look like object properties", () => {
  it("does not treat a read such as 'constructor' or '__proto__' as an expected SKU", () => {
    const session = createScanSession({ expected: [{ sku: "CAM-FX3-01", templateId: "t3", count: 1 }] });
    const { results } = scanAll(session, ["constructor", "__proto__", "toString"]);
    expect(results.map((r) => r.status)).toEqual(["wrong", "wrong", "wrong"]);
  });

  it("accepts a SKU with an expected name that is also an object property name", () => {
    const session = createScanSession({ expected: [{ sku: "constructor", templateId: "t3", count: 1 }] });
    const { results, session: after } = scanAll(session, ["constructor"]);
    expect(results[0].status).toBe("pass");
    expect(sessionSummary(after).allPass).toBe(true);
  });
});

describe("normalizeScan", () => {
  it("strips CR, LF, tab and spaces around the read", () => {
    expect(normalizeScan("  CAM-FX3-01\r\n")).toBe("CAM-FX3-01");
    expect(normalizeScan("\tKIT_001\t")).toBe("KIT_001");
    expect(normalizeScan(undefined)).toBe("");
  });
});

describe("parseManifest", () => {
  it("reads the expected list from JSON text and keeps the job id", () => {
    const m = parseManifest(JSON.stringify(manifest));
    expect(m.jobId).toBe("J-20261209-093012-ab12");
    expect(m.expected).toHaveLength(3);
    expect(m.expected[2]).toEqual({ sku: "KIT_001", templateId: "t4", count: 2 });
  });

  it("counts placements when a manifest has pages but no expected list", () => {
    const m = parseManifest({
      jobId: "J1",
      pages: [
        {
          placements: [
            { sku: "A-01", templateId: "t3" },
            { sku: "A-01", templateId: "t3" },
            { sku: "B-01", templateId: "t2x" },
          ],
        },
      ],
    });
    expect(m.expected).toEqual([
      { sku: "A-01", templateId: "t3", count: 2 },
      { sku: "B-01", templateId: "t2x", count: 1 },
    ]);
  });

  it("gives a plain error for bad input", () => {
    expect(() => parseManifest("{not json")).toThrow("not valid JSON");
    expect(() => parseManifest({ hello: 1 })).toThrow("no expected label list");
  });
});

describe("scan session", () => {
  it("passes every expected label once and completes", () => {
    const { session, results } = scanAll(createScanSession(manifest, { now: AT }), [
      "CAM-FX3-01",
      "LNS-SIG-2470-01",
      "KIT_001",
      "KIT_001",
    ]);
    expect(results.map((r) => r.status)).toEqual(["pass", "pass", "pass", "pass"]);
    const sum = sessionSummary(session);
    expect(sum.passed).toBe(4);
    expect(sum.expectedLabels).toBe(4);
    expect(sum.complete).toBe(true);
    expect(sum.allPass).toBe(true);
    expect(sessionRows(session).every((r) => r.status === "pass")).toBe(true);
  });

  it("marks a SKU that is not in the job as wrong", () => {
    const { session, results } = scanAll(createScanSession(manifest), ["CAB-DTAP-USBC-02"]);
    expect(results[0].status).toBe("wrong");
    expect(results[0].sku).toBeNull();
    expect(sessionSummary(session).wrong).toBe(1);
    expect(sessionSummary(session).allPass).toBe(false);
  });

  it("marks a second scan of a single label as a duplicate", () => {
    const { session, results } = scanAll(createScanSession(manifest), ["CAM-FX3-01", "CAM-FX3-01"]);
    expect(results.map((r) => r.status)).toEqual(["pass", "duplicate"]);
    const row = sessionRows(session).find((r) => r.sku === "CAM-FX3-01");
    expect(row.passed).toBe(1);
    expect(row.duplicates).toBe(1);
    expect(row.status).toBe("extra");
  });

  it("accepts intentional copies up to the expected count, then flags the next as duplicate", () => {
    const { session, results } = scanAll(createScanSession(manifest), ["KIT_001", "KIT_001", "KIT_001"]);
    expect(results.map((r) => r.status)).toEqual(["pass", "pass", "duplicate"]);
    const row = sessionRows(session).find((r) => r.sku === "KIT_001");
    expect(row.expected).toBe(2);
    expect(row.passed).toBe(2);
  });

  it("merges repeated rows for the same SKU and size into one count", () => {
    const s = createScanSession([
      { sku: "A-01", count: 1 },
      { sku: "A-01", count: 1 },
    ]);
    expect(sessionRows(s)[0].expected).toBe(2);
  });

  it("treats an empty or whitespace-only read as unreadable", () => {
    const { session, results } = scanAll(createScanSession(manifest), ["", "\r\n", "   "]);
    expect(results.map((r) => r.status)).toEqual(["unreadable", "unreadable", "unreadable"]);
    expect(sessionSummary(session).unreadable).toBe(3);
    expect(sessionSummary(session).passed).toBe(0);
  });

  it("records a label that would not scan, for reprint", () => {
    const { session, scan } = recordUnreadable(createScanSession(manifest), "cam-fx3-01", { at: AT });
    expect(scan.status).toBe("unreadable");
    expect(scan.sku).toBe("CAM-FX3-01");
    const row = sessionRows(session).find((r) => r.sku === "CAM-FX3-01");
    expect(row.status).toBe("failed");
    expect(reprintList(session, { includeMissing: false })).toEqual([
      { sku: "CAM-FX3-01", templateId: "t3", reason: "Would not scan" },
    ]);
  });

  it("matches a different letter case with a warning", () => {
    const { session, results } = scanAll(createScanSession(manifest), ["cam-fx3-01"]);
    expect(results[0].status).toBe("pass");
    expect(results[0].sku).toBe("CAM-FX3-01");
    expect(results[0].warning).toContain("Letter case differs");
    expect(sessionSummary(session).caseWarnings).toBe(1);
  });

  it("can require exact letter case", () => {
    const { results } = scanAll(createScanSession(manifest, { caseInsensitiveMatch: false }), ["cam-fx3-01"]);
    expect(results[0].status).toBe("wrong");
  });

  it("is case-sensitive first: an exact match wins over a case-insensitive one", () => {
    const { results } = scanAll(createScanSession([{ sku: "ab-01" }, { sku: "AB-01" }]), ["AB-01", "ab-01"]);
    expect(results.map((r) => r.sku)).toEqual(["AB-01", "ab-01"]);
    expect(results.every((r) => !r.warning)).toBe(true);
  });

  it("tracks missing labels", () => {
    const { session } = scanAll(createScanSession(manifest), ["KIT_001"]);
    const sum = sessionSummary(session);
    expect(sum.missing).toBe(3);
    expect(sum.complete).toBe(false);
    const rows = sessionRows(session);
    expect(rows.find((r) => r.sku === "KIT_001")).toMatchObject({ passed: 1, missing: 1, status: "missing" });
    expect(rows.find((r) => r.sku === "CAM-FX3-01").status).toBe("missing");
  });

  it("undoes the last scan for a retest", () => {
    let { session } = scanAll(createScanSession(manifest), ["CAM-FX3-01", "CAM-FX3-01"]);
    session = undoLastScan(session);
    expect(session.scans).toHaveLength(1);
    expect(sessionSummary(session).duplicate).toBe(0);
    // Undo also removes the failure a "would not scan" entry added.
    session = recordUnreadable(session, "KIT_001").session;
    expect(session.failures).toHaveLength(1);
    session = undoLastScan(session);
    expect(session.failures).toHaveLength(0);
    expect(undoLastScan(resetScans(session)).scans).toHaveLength(0);
  });

  it("clears one SKU for a retest without touching the others", () => {
    let { session } = scanAll(createScanSession(manifest), ["CAM-FX3-01", "CAM-FX3-01", "KIT_001"]);
    session = markFailed(session, "CAM-FX3-01", "Smudged");
    session = clearSku(session, "CAM-FX3-01");
    const rows = sessionRows(session);
    expect(rows.find((r) => r.sku === "CAM-FX3-01")).toMatchObject({
      passed: 0,
      duplicates: 0,
      failed: 0,
      status: "missing",
    });
    expect(rows.find((r) => r.sku === "KIT_001").passed).toBe(1);
  });

  it("does not change the session it was given", () => {
    const s0 = createScanSession(manifest);
    recordScan(s0, "CAM-FX3-01");
    expect(s0.scans).toHaveLength(0);
  });
});

describe("reprint list", () => {
  it("lists failed labels first, then every missing label, one entry per label", () => {
    let { session } = scanAll(createScanSession(manifest), ["LNS-SIG-2470-01"]);
    session = markFailed(session, "LNS-SIG-2470-01", "Smudged print");
    session = recordUnreadable(session, "KIT_001").session;
    const list = reprintList(session);
    expect(list).toEqual([
      { sku: "LNS-SIG-2470-01", templateId: "t2x", reason: "Smudged print" },
      { sku: "KIT_001", templateId: "t4", reason: "Would not scan" },
      { sku: "CAM-FX3-01", templateId: "t3", reason: "Missing: not scanned" },
      { sku: "KIT_001", templateId: "t4", reason: "Missing: not scanned" },
    ]);
  });

  it("splits missing copies across sizes in job order", () => {
    let s = createScanSession([
      { sku: "A-01", templateId: "t3", count: 1 },
      { sku: "A-01", templateId: "t1", count: 2 },
    ]);
    s = recordScan(s, "A-01").session;
    expect(reprintList(s).map((r) => r.templateId)).toEqual(["t1", "t1"]);
  });

  it("is empty when every label passed", () => {
    const { session } = scanAll(createScanSession(manifest), ["CAM-FX3-01", "LNS-SIG-2470-01", "KIT_001", "KIT_001"]);
    expect(reprintList(session)).toEqual([]);
  });
});

describe("reports", () => {
  it("writes a CSV with the summary, per-SKU table and scan log", () => {
    const { session } = scanAll(createScanSession(manifest, { now: AT }), [
      "CAM-FX3-01",
      "=HYPERLINK(1)",
      "KIT_001",
      'A,"B',
    ]);
    const csv = sessionReportCsv(session, { sizeName: (id) => ({ t3: "70 x 30 mm" })[id] || id });
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Babin Sticker Studio scan check");
    expect(csv).toContain("Job,J-20261209-093012-ab12");
    expect(csv).toContain("Expected labels,4");
    expect(csv).toContain("Result,INCOMPLETE");
    expect(csv).toContain("SKU,Size,Expected,Passed,Duplicates,Unreadable,Failed,Missing,Status");
    expect(csv).toContain("CAM-FX3-01,70 x 30 mm,1,1,0,0,0,0,Pass");
    expect(csv).toContain("KIT_001,t4,2,1,0,0,0,1,Missing");
    // Wrong reads are logged, made safe for spreadsheets and quoted when needed.
    expect(csv).toContain(`2,${AT},'=HYPERLINK(1),wrong,,`);
    expect(csv).toContain(`"A,""B",wrong`);
  });

  it("gives a one-line text summary", () => {
    const { session } = scanAll(createScanSession(manifest), ["CAM-FX3-01", "LNS-SIG-2470-01", "KIT_001", "KIT_001"]);
    expect(sessionReportText(session)).toMatch(/^All labels passed: 4\/4 passed/);
    expect(sessionReportText(createScanSession(manifest))).toMatch(/^Check not complete: 0\/4 passed, 4 missing/);
  });
});
