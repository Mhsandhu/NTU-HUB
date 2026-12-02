import type { Resource } from "@/types/resource";

export function resourceAudience(resource: Pick<Resource, "scope" | "target_batch" | "semester">) {
  if (resource.scope === "batch") return `Batch ${resource.target_batch}`;
  return [resource.target_batch && `Batch ${resource.target_batch}`, `Semester ${resource.semester}`].filter(Boolean).join(" · ");
}

export function matchesCourseResources(
  resource: Resource,
  context: { department: string; batch?: string; semester?: number; id?: string; codes: string[] },
) {
  if (resource.department_code !== context.department) return false;
  if (resource.scope === "batch" || resource.scope === "semester") {
    const batchMatches = !!context.batch && (
      context.batch === resource.target_batch ||
      (/^\d{4}$/.test(resource.target_batch ?? "") && context.batch.startsWith(`${resource.target_batch}-`))
    );
    return batchMatches &&
      (resource.scope === "batch" || resource.semester === context.semester);
  }
  return context.id && resource.course_id
    ? context.id === resource.course_id
    : context.codes.includes(resource.course_code);
}
