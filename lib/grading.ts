export const gradeScale = [
  { value: "A+/A", label: "A+ / A", minimum: 85, points: 4 },
  { value: "A-", label: "A-", minimum: 80, points: 3.67 },
  { value: "B+", label: "B+", minimum: 75, points: 3.33 },
  { value: "B", label: "B", minimum: 70, points: 3 },
  { value: "B-", label: "B-", minimum: 65, points: 2.67 },
  { value: "C+", label: "C+", minimum: 60, points: 2.33 },
  { value: "C", label: "C", minimum: 55, points: 2 },
  { value: "C-", label: "C-", minimum: 50, points: 1.67 },
  { value: "D+", label: "D+", minimum: 45, points: 1.33 },
  { value: "D", label: "D", minimum: 40, points: 1 },
  { value: "F", label: "F", minimum: 0, points: 0 },
] as const;

export type Grade = (typeof gradeScale)[number]["value"];

export interface GradedCourse {
  creditHours: number;
  grade: Grade | "";
}

export interface GpaTotals {
  sgpa: number | null;
  creditHours: number;
  qualityPoints: number;
  gradedCourses: number;
  totalCourses: number;
}

export function getGradePoints(grade: Grade | ""): number | null {
  return gradeScale.find((item) => item.value === grade)?.points ?? null;
}

export function getGradeFromMarks(marks: number): Grade {
  if (!Number.isFinite(marks) || marks < 0 || marks > 100) {
    throw new RangeError("Marks must be between 0 and 100.");
  }
  return gradeScale.find((item) => marks >= item.minimum)?.value ?? "F";
}

export function calculateGpa(courses: GradedCourse[]): GpaTotals {
  const graded = courses.filter((course) => course.creditHours > 0 && course.grade);
  const creditHours = graded.reduce((sum, course) => sum + course.creditHours, 0);
  const qualityPoints = graded.reduce(
    (sum, course) => sum + course.creditHours * (getGradePoints(course.grade) ?? 0),
    0,
  );

  return {
    sgpa: creditHours === 0 ? null : qualityPoints / creditHours,
    creditHours,
    qualityPoints,
    gradedCourses: graded.length,
    totalCourses: courses.filter((course) => course.creditHours > 0).length,
  };
}

export function calculateProjectedCgpa(
  previousCgpa: number,
  previousCredits: number,
  semesterQualityPoints: number,
  semesterCredits: number,
): number | null {
  const totalCredits = previousCredits + semesterCredits;
  if (totalCredits <= 0) return null;
  return (
    (previousCgpa * previousCredits + semesterQualityPoints) /
    totalCredits
  );
}

export function calculateRequiredSgpa(
  currentCgpa: number,
  completedCredits: number,
  targetCgpa: number,
  currentSemesterCredits: number,
): number | null {
  if (currentSemesterCredits <= 0) return null;
  return (
    (targetCgpa * (completedCredits + currentSemesterCredits) -
      currentCgpa * completedCredits) /
    currentSemesterCredits
  );
}

export function calculateFinalMarkNeeded(
  earnedCoursePoints: number,
  finalWeight: number,
  targetMinimum: number,
): number | null {
  if (
    !Number.isFinite(earnedCoursePoints) || !Number.isFinite(finalWeight) ||
    !Number.isFinite(targetMinimum) || finalWeight <= 0 || finalWeight > 100 ||
    earnedCoursePoints < 0 || earnedCoursePoints > 100 - finalWeight ||
    targetMinimum < 0 || targetMinimum > 100
  ) return null;

  return Math.max(0, ((targetMinimum - earnedCoursePoints) * 100) / finalWeight);
}
