import type { Course, Semester } from "@/types/studyPlan";

export const theoryMarkFields = [
  { key: "mid", label: "Mid", maximum: 30 },
  { key: "final", label: "Final", maximum: 40 },
  { key: "sessional", label: "Sessional", maximum: 30 },
] as const;

export const requestedGradeScale = [
  { grade: "A+", minimum: 85, gradePoint: 4.0, tone: "emerald" },
  { grade: "A", minimum: 80, gradePoint: 3.7, tone: "blue" },
  { grade: "B+", minimum: 75, gradePoint: 3.3, tone: "violet" },
  { grade: "B", minimum: 70, gradePoint: 3.0, tone: "indigo" },
  { grade: "C+", minimum: 65, gradePoint: 2.5, tone: "amber" },
  { grade: "C", minimum: 60, gradePoint: 2.0, tone: "orange" },
  { grade: "D", minimum: 50, gradePoint: 1.0, tone: "rose" },
  { grade: "F", minimum: 0, gradePoint: 0, tone: "slate" },
] as const;

export type MarkField =
  | (typeof theoryMarkFields)[number]["key"]
  | "total";

export type CourseMarks = Partial<Record<MarkField, string>>;
export type MarksByCourse = Record<string, CourseMarks>;

export interface CourseEvaluation {
  complete: boolean;
  score?: number;
  grade?: string;
  gradePoint?: number;
  issue?: string;
}

export interface GpaSummary {
  gpa: number | null;
  enteredCourses: number;
  totalCourses: number;
  earnedCredits: number;
  isComplete: boolean;
}

export function getCourseKey(semester: number, courseIndex: number): string {
  return `semester-${semester}-course-${courseIndex}`;
}

export function getGradeForScore(score: number) {
  return requestedGradeScale.find((band) => score >= band.minimum)!;
}

export function evaluateCourse(
  course: Course,
  marks: CourseMarks | undefined,
): CourseEvaluation | null {
  if (course.creditHours === 0) return null;

  const fields =
    course.category === "lab"
      ? [{ key: "total" as const, label: "Total", maximum: 100 }]
      : theoryMarkFields;
  const values: number[] = [];

  for (const field of fields) {
    const rawValue = marks?.[field.key];
    if (rawValue === undefined || rawValue.trim() === "") continue;

    const value = Number(rawValue);
    if (!Number.isFinite(value) || value < 0 || value > field.maximum) {
      return {
        complete: false,
        issue: `${field.label} marks must be between 0 and ${field.maximum}.`,
      };
    }
    values.push(value);
  }

  if (values.length !== fields.length) return { complete: false };

  const score = Math.round(values.reduce((sum, value) => sum + value, 0) * 100) / 100;
  const gradeBand = getGradeForScore(score);
  return {
    complete: true,
    score,
    grade: gradeBand.grade,
    gradePoint: gradeBand.gradePoint,
  };
}

function summarizeCourses(
  courses: Course[],
  courseKeys: string[],
  scores: MarksByCourse,
): GpaSummary {
  const creditCourses = courses.filter((course) => course.creditHours > 0);
  const gradedCourses = creditCourses
    .map((course, index) => ({
      course,
      evaluation: evaluateCourse(course, scores[courseKeys[index]]),
    }))
    .filter(
      (
        entry,
      ): entry is {
        course: Course;
        evaluation: CourseEvaluation & { gradePoint: number };
      } => entry.evaluation?.gradePoint !== undefined,
    );
  const earnedCredits = gradedCourses.reduce(
    (total, entry) => total + entry.course.creditHours,
    0,
  );
  const qualityPoints = gradedCourses.reduce(
    (total, entry) =>
      total + entry.course.creditHours * entry.evaluation.gradePoint,
    0,
  );

  return {
    gpa:
      earnedCredits === 0
        ? null
        : Math.round((qualityPoints / earnedCredits) * 100) / 100,
    enteredCourses: gradedCourses.length,
    totalCourses: creditCourses.length,
    earnedCredits,
    isComplete: gradedCourses.length === creditCourses.length,
  };
}

export function summarizeSemester(
  semester: Semester,
  scores: MarksByCourse,
): GpaSummary {
  const eligible = semester.courses.filter((course) => course.creditHours > 0);
  const keys = eligible.map((course) =>
    getCourseKey(
      semester.number,
      semester.courses.findIndex((candidate) => candidate === course),
    ),
  );
  return summarizeCourses(eligible, keys, scores);
}

export function summarizeStudyPlan(
  semesters: Semester[],
  scores: MarksByCourse,
): GpaSummary {
  const courses: Course[] = [];
  const keys: string[] = [];

  for (const semester of semesters) {
    semester.courses.forEach((course, index) => {
      if (course.creditHours === 0) return;
      courses.push(course);
      keys.push(getCourseKey(semester.number, index));
    });
  }

  return summarizeCourses(courses, keys, scores);
}

export function isValidMarksSnapshot(value: unknown): value is MarksByCourse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  return Object.values(value).every((courseMarks) => {
    if (
      typeof courseMarks !== "object" ||
      courseMarks === null ||
      Array.isArray(courseMarks)
    ) {
      return false;
    }
    return Object.entries(courseMarks).every(
      ([field, score]) =>
        ["mid", "final", "sessional", "total"].includes(field) &&
        typeof score === "string",
    );
  });
}
