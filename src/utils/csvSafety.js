// Spreadsheet programs run a cell that starts with = + - @ or a tab or carriage return as a formula.
// Names, notes and other fields come from people, so a value such as "=HYPERLINK(...)" gets an
// apostrophe in front. The spreadsheet then shows it as plain text. Other values are returned as they are.
// A line feed or spaces before the formula character count too: " =1+1" and "\n=1+1" are formulas in some programs.
const FORMULA_START = /^[\t\r\n ]*[=+\-@]|^[\t\r\n]/;

export function csvSafeText(value) {
  const text = value === undefined || value === null ? "" : String(value);
  return FORMULA_START.test(text) ? `'${text}` : text;
}

// Applies csvSafeText to every string field of one exported row. Other values are kept unchanged.
export function csvSafeRow(row) {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, typeof value === "string" ? csvSafeText(value) : value])
  );
}
