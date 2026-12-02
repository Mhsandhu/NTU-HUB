export const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export type Weekday = typeof weekdays[number];
export type DeadlineKind = "Assignment" | "Quiz" | "Exam" | "Other";

export type ClassEntry = { id: string; title: string; day: Weekday; start: string; end: string; location: string; semesterKey?: string };
export type Deadline = { id: string; title: string; kind: DeadlineKind; date: string; done: boolean; semesterKey?: string; reminders?: boolean };
export type Planner = { classes: ClassEntry[]; deadlines: Deadline[] };

export const emptyPlanner: Planner = { classes: [], deadlines: [] };
export const deadlineKinds: DeadlineKind[] = ["Assignment", "Quiz", "Exam", "Other"];

export function campusToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi", weekday: "long", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  return { day: get("weekday") as Weekday, date: [get("year"), get("month"), get("day")].join("-") };
}

export function formatDeadlineDate(date: string) {
  return new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
}

export function campusTime() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date());
}

export function classesForDay(classes: ClassEntry[], day: Weekday) {
  return classes.filter(entry => entry.day === day).sort((a, b) => a.start.localeCompare(b.start));
}

export function nextScheduledClass(classes: ClassEntry[], today: Weekday, currentTime: string) {
  const todayIndex = weekdays.indexOf(today);
  for (let offset = 0; offset <= weekdays.length; offset += 1) {
    const weekday = weekdays[(todayIndex + offset) % weekdays.length];
    const entry = classesForDay(classes, weekday).find(item => offset > 0 || item.end > currentTime);
    if (entry) return { entry, daysUntil: offset, inProgress: offset === 0 && entry.start <= currentTime };
  }
}

export function entriesForSemester<T extends ClassEntry | Deadline>(entries: T[], semesterKey?: string) {
  return entries.filter(entry => !entry.semesterKey || entry.semesterKey === semesterKey);
}

export function findClassConflict(classes: ClassEntry[], candidate: ClassEntry) {
  return classes.find(entry =>
    entry.id !== candidate.id && entry.day === candidate.day &&
    entry.start < candidate.end && candidate.start < entry.end
  );
}

export function saveEntry<T extends { id: string }>(entries: T[], next: T) {
  return entries.some(entry => entry.id === next.id)
    ? entries.map(entry => entry.id === next.id ? next : entry)
    : [...entries, next];
}

export function readPlanner(raw: string | null): Planner {
  if (!raw) return emptyPlanner;
  const value = JSON.parse(raw) as Planner;
  if (!Array.isArray(value?.classes) || !Array.isArray(value?.deadlines)) {
    throw new Error("Invalid planner data");
  }
  return value;
}
