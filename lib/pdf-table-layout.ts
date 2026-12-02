type TextCell = { str: string; transform: number[] };

function isTextCell(item: unknown): item is TextCell {
  if (!item || typeof item !== "object") return false;
  const cell = item as Partial<TextCell>;
  return typeof cell.str === "string" && !!cell.str.trim() &&
    Array.isArray(cell.transform) && Number.isFinite(cell.transform[4]) &&
    Number.isFinite(cell.transform[5]);
}

const x = (cell: TextCell) => cell.transform[4];
const y = (cell: TextCell) => cell.transform[5];

function readLines(cells: TextCell[]) {
  const rows: TextCell[][] = [];
  for (const cell of cells.sort((a,b) => y(b)-y(a))) {
    const last = rows.at(-1);
    if (last && Math.abs(y(last[0])-y(cell)) <= 2) last.push(cell);
    else rows.push([cell]);
  }
  return rows.map(row => row.sort((a,b) => x(a)-x(b)).map(c => c.str.trim()).join(" "));
}

// Repeated Code / Course Title / CR headers describe independent tables on
// the same page. Read each table vertically before proceeding to its neighbour.
export function getPageLines(items: unknown[]): string[] {
  const cells = items.filter(isTextCell);
  const headers = cells.filter(c => /^(?:course )?code$/i.test(c.str.trim()));
  const starts = [...new Set(headers.map(c => Math.round(x(c))))].sort((a,b)=>a-b);
  if (!starts.length) return readLines(cells);
  const footer = cells.find(c => /^(industrial internship|industrial training)\b/i.test(c.str.trim()) && !headers.some(h => Math.abs(x(h)-x(c))<4) && !cells.some(k => /[A-Z]{2,}-\d{3}/.test(k.str) && Math.abs(y(k)-y(c))<2));
  const lines: string[] = [];
  for (const [index,start] of starts.entries()) {
    const right = starts[index+1] ?? Infinity;
    const column = cells.filter(c => (index === 0 || x(c)>=start-2) && x(c)<right-2 && (!footer || y(c)>y(footer)+4));
    const anchors = column.filter(c => /^\s*[A-Z]{2,6}\s*[-–—]?\s*(?:\d{3,5}|\d?X{3,4})[A-Z]?\s*$/.test(c.str));
    const rowFor = new Map<TextCell,TextCell[]>();
    const loose: TextCell[] = [];
    for (const cell of column) {
      const nearest = anchors.reduce<TextCell | undefined>((best,a) =>
        !best || Math.abs(y(a)-y(cell))<Math.abs(y(best)-y(cell)) ? a : best,undefined);
      const tolerance = Math.max(2,Math.abs(cell.transform[3])*.85);
      if (nearest && Math.abs(y(nearest)-y(cell))<=tolerance && !/^(total|.*semester.*)$/i.test(cell.str.trim())) {
        const row = rowFor.get(nearest) ?? [];
        row.push(cell);
        rowFor.set(nearest,row);
      } else loose.push(cell);
    }
    const records = [...rowFor].map(([anchor,row]) => ({
      at:y(anchor), text:row.sort((a,b)=>Math.abs(x(a)-x(b))<2 ? y(b)-y(a) : x(a)-x(b)).map(c=>c.str.trim()).join(" ")
    }));
    const looseRows: TextCell[][] = [];
    for (const cell of loose.sort((a,b)=>y(b)-y(a))) {
      const last = looseRows.at(-1);
      if (last && Math.abs(y(last[0])-y(cell))<=2) last.push(cell);
      else looseRows.push([cell]);
    }
    for (const row of looseRows) records.push({at:y(row[0]),text:readLines(row).join(" ")});
    if (!anchors.length) lines.push(...readLines(column));
    else lines.push(...records.sort((a,b)=>b.at-a.at).map(r=>r.text));
  }
  if (footer) lines.push(...readLines(cells.filter(c=>y(c)<=y(footer)+4)));
  return lines;
}
