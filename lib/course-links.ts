import type { Course, StudyPlan } from "@/types/studyPlan";

export function getCourseLinks(plan: StudyPlan, semester: number, course: Course, index: number) {
  const { department, batch } = plan;
  const courseId = course.id ?? `${department}-${batch}-${semester}-${index}`;
  return {
    marks: `/gpa-calculator?${new URLSearchParams({ department, batch, semester: String(semester), course: courseId })}`,
    papers: `/past-papers?${new URLSearchParams({
      course: course.code, department, batch, semester: String(semester), courseId, aliases: JSON.stringify(course.previousCodes ?? []),
    })}`,
  };
}
