/** A small RFC 4180 reader and writer. No dependencies, so the data scripts run with nothing installed. */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (quoted) throw new Error("CSV ends inside a quoted field");
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function cell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function toCsv(rows: readonly (readonly string[])[]): string {
  return `${rows.map((row) => row.map(cell).join(",")).join("\n")}\n`;
}

/** Rows as objects keyed by the header line. Throws when the header is not exactly `columns`. */
export function parseTable(text: string, columns: readonly string[]): Record<string, string>[] {
  const [header, ...body] = parseCsv(text);
  if (!header || header.join(",") !== columns.join(",")) throw new Error(`Expected the header ${columns.join(",")}`);
  return body.map((cells, n) => {
    if (cells.length !== columns.length) throw new Error(`Line ${n + 2} has ${cells.length} fields, expected ${columns.length}`);
    return Object.fromEntries(columns.map((name, i) => [name, cells[i] ?? ""]));
  });
}
