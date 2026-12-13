// The rows of a spreadsheet import. A file and pasted text end in the same rows, so both use these helpers.
import Papa from "papaparse";

const SAMPLE_CHARS = 40;

/**
 * Rows from text pasted out of a spreadsheet: tab-separated (Excel and Sheets) or comma-separated, with the first line
 * as the column headers. Returns { rows, headers } or { error }. Values stay text, so a code such as 007 keeps its zeros.
 */
export function parsePastedRows(text) {
  const source = String(text ?? "").replace(/\r\n?/g, "\n");
  if (!source.trim()) return { error: "Paste the rows first." };
  const parsed = Papa.parse(source, {
    header: true,
    skipEmptyLines: true,
    delimitersToGuess: ["\t", ",", ";"],
  });
  const headers = parsed.meta?.fields || [];
  if (headers.length === 0) return { error: "The first pasted line must hold the column headers." };
  if (parsed.data.length === 0) return { error: "The pasted text has column headers but no rows." };
  return { rows: parsed.data, headers };
}

/**
 * The first sheet of an Excel workbook as rows. Each cell is read as the text it shows, so a code formatted to keep its
 * leading zeros (007 from a 000 format, for example) keeps them. Returns { rows, headers } or { error }.
 */
export function workbookRows(XLSX, buffer) {
  const workbook = XLSX.read(buffer, { type: "array" });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) return { error: "Excel workbook has no sheets." };
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { raw: false, defval: "" });
  if (rows.length === 0) return { error: "Excel sheet contains no data rows." };
  const headers = Object.keys(rows[0] || {});
  if (headers.length === 0) return { error: "Excel sheet contains no valid column headers." };
  return { rows, headers };
}

/**
 * The first values of a spreadsheet column, for the mapping preview. Blank values are skipped, and each value is shortened
 * so one long cell cannot stretch the table. Returns an array of up to `limit` strings.
 */
export function sampleValues(rows = [], header, limit = 2) {
  if (!header) return [];
  const samples = [];
  for (const row of rows) {
    const value = String(row?.[header] ?? "").trim();
    if (!value || samples.includes(value)) continue;
    samples.push(value.length > SAMPLE_CHARS ? `${value.slice(0, SAMPLE_CHARS - 1)}…` : value);
    if (samples.length >= limit) break;
  }
  return samples;
}

/**
 * Problems with a column mapping that the operator must fix: a column that is no longer in the spreadsheet, and one column
 * given to two fields. A missing column is shown by the mapping table itself. Returns [] when the mapping is usable.
 */
export function mappingProblems(mapping = {}, headers = [], fields = []) {
  const problems = [];
  for (const field of fields) {
    const column = mapping[field.key];
    if (column && !headers.includes(column))
      problems.push(`${field.label} uses "${column}", which is not in the spreadsheet.`);
  }
  const byColumn = new Map();
  for (const field of fields) {
    const column = mapping[field.key];
    if (!column) continue;
    if (!byColumn.has(column)) byColumn.set(column, []);
    byColumn.get(column).push(field.label);
  }
  for (const [column, labels] of byColumn) {
    if (labels.length > 1) problems.push(`"${column}" is used for more than one field: ${labels.join(", ")}.`);
  }
  return problems;
}
