export const timetableBucket = "official-timetables";

export type TimetableKey = { program: string; batch: string; semester: number; section: string };
export type Timetable = TimetableKey & {
  label: string; image_path: string; source_name: string; page_number: number; updated_at: string;
};

export function programKey(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function timetableKey(row: TimetableKey) {
  return `${row.program}/${row.batch}/${row.semester}/${row.section}`;
}

export function sectionLabel(row: TimetableKey) {
  return `Semester ${row.semester} · ${row.section === "ALL" ? "Single section" : `Section ${row.section}`}`;
}

export function timetableHeading(lines: string[]) {
  const heading = lines.slice(0, 5).join("\n");
  const term = /\b(Fall|Spring)[\s-]+(20\d{2})\b/i.exec(heading);
  const match = /\b((?:BS\s+Data\s+Analytics|[A-Z]{2,10}))\s+([1-8])(?:st|nd|rd|th)\b(?:\s*\(([A-Z0-9-]+)\))?/i.exec(heading);
  const semester = Number(match?.[2] ?? 0);
  const section = match ? match[3]?.toUpperCase() ?? "ALL" : "";
  const spring = term?.[1].toLowerCase() === "spring";
  const batch = term && semester && semester % 2 === (spring ? 0 : 1)
    ? String(Number(term[2]) - Math.floor((semester - 1) / 2) - Number(spring))
    : "";
  return { label: match?.[1] ?? "", batch, semester, section };
}
