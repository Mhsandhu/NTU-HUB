export const resourceTypes = ["Midterm", "Final", "Quiz", "Notes", "Past Papers", "Mixed Materials"] as const;
export type ResourceType = (typeof resourceTypes)[number];

export type ResourceFileType = "pdf" | "image" | "drive" | "zip";
export type ResourceScope = "course" | "semester" | "batch";
export type ResourceStatus = "pending" | "approved" | "rejected";

export interface Resource {
  id: string;
  course_id?: string | null;
  course_code: string;
  course_title: string;
  department_code: string;
  semester: number | null;
  scope?: ResourceScope;
  target_batch?: string | null;
  title: string;
  resource_type: ResourceType;
  teacher_name: string;
  year: string;
  file_url: string;
  file_type: ResourceFileType;
  contributor_name: string;
  contributor_batch: string;
  contributor_id: string | null;
  status: ResourceStatus;
  created_at: string;
}

export interface NewResource {
  course_id?: string | null;
  course_code: string;
  course_title: string;
  department_code: string;
  semester: number | null;
  scope?: ResourceScope;
  target_batch?: string | null;
  title: string;
  resource_type: ResourceType;
  teacher_name: string;
  year: string;
  file_url: string;
  file_type: ResourceFileType;
  contributor_name: string;
  contributor_batch: string;
  contributor_id: string;
  status: "pending";
}
