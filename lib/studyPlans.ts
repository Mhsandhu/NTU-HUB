import bscs2023 from "@/data/bscs-2023.json";
import type { CourseCategory, StudyPlan } from "@/types/studyPlan";

function parseCourseCategory(category: string | undefined): CourseCategory | undefined {
  if (
    category === undefined ||
    category === "lab" ||
    category === "elective" ||
    category === "non-credit"
  ) {
    return category;
  }
  throw new Error(`Unknown study-plan course category: ${category}`);
}

const bscs2023Plan: StudyPlan = {
  ...bscs2023,
  semesters: bscs2023.semesters.map((semester) => ({
    ...semester,
    courses: semester.courses.map((course) => ({
      ...course,
      category: parseCourseCategory(course.category),
    })),
  })),
};

export const studyPlans: StudyPlan[] = [bscs2023Plan];

export const availableDepartments = Array.from(
  new Map(
    studyPlans.map((plan) => [
      plan.department,
      { id: plan.department, label: plan.departmentLabel },
    ]),
  ).values(),
);

export function getBatchesForDepartment(department: string): StudyPlan[] {
  return studyPlans.filter((plan) => plan.department === department);
}

export function getStudyPlan(
  department: string,
  batch: string,
): StudyPlan | undefined {
  return studyPlans.find(
    (plan) => plan.department === department && plan.batch === batch,
  );
}

export function getSemesterCreditHours(
  courses: StudyPlan["semesters"][number]["courses"],
): number {
  return courses.reduce((total, course) => total + course.creditHours, 0);
}

export const allCourses = studyPlans.flatMap((plan) =>
  plan.semesters.flatMap((semester) =>
    semester.courses.map((course, index) => ({
      ...course,
      semester: semester.number,
      department: plan.department,
      batch: plan.batch,
      courseIndex: index,
    })),
  ),
);

export type StudyPlanCourse = (typeof allCourses)[number];

export function getAllCourses(plans: StudyPlan[]): StudyPlanCourse[] {
  return plans.flatMap((plan) =>
    plan.semesters.flatMap((semester) =>
      semester.courses.map((course, courseIndex) => ({
        ...course,
        semester: semester.number,
        department: plan.department,
        batch: plan.batch,
        courseIndex,
      })),
    ),
  );
}

export function getDepartmentsForPlans(plans: StudyPlan[]) {
  return Array.from(
    new Map(
      plans.map((plan) => [
        plan.department,
        { id: plan.department, label: plan.departmentLabel },
      ]),
    ).values(),
  );
}
