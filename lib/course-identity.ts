import type { Course, Semester } from "@/types/studyPlan";

export function identifyCourses(semesters: Semester[], department: string, batch: string): Semester[] {
  return semesters.map(s => ({ ...s, courses: s.courses.map((course, index) => ({
    ...course, id: course.id ?? `${department}-${batch}-${s.number}-${index}`,
  })) }));
}

export function compareImport(previous: Semester[], incoming: Semester[]) {
  const changes: string[] = [];
  const semesters = incoming.map(semester => {
    const remaining = [...(previous.find(s => s.number === semester.number)?.courses ?? [])];
    const courses = semester.courses.map(course => {
      const sameCode = remaining.filter(old => old.code === course.code);
      const sameTitle = remaining.filter(old => old.title.toLowerCase() === course.title.toLowerCase());
      const old = sameCode.find(candidate => sameTitle.includes(candidate)) ??
        (sameCode.length === 1 ? sameCode[0] : sameTitle.length === 1 ? sameTitle[0] : undefined);
      if (old) remaining.splice(remaining.indexOf(old), 1);
      const label = `Semester ${semester.number} · ${course.code} · ${course.title}`;
      if (!old) changes.push(`Added: ${label}`);
      else if (old.code !== course.code || old.title !== course.title || old.creditHours !== course.creditHours || old.category !== course.category)
        changes.push(`Changed: ${label} (${old.creditHours} → ${course.creditHours} Cr)`);
      return { ...course, id: old?.id ?? crypto.randomUUID(), previousCodes: courseAliases(old, course.code) };
    });
    for (const old of remaining) changes.push(`Removed: Semester ${semester.number} · ${old.code} · ${old.title}`);
    return { ...semester, courses };
  });
  return { semesters, changes };
}

export function courseAliases(old: Course | undefined, current: string) {
  return [...new Set([...(old?.previousCodes ?? []), old?.code].filter((code): code is string => !!code && code !== current))];
}
