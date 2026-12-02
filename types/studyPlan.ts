export type CourseCategory = "lab" | "elective" | "non-credit";

export interface Course {
  id?: string;
  previousCodes?: string[];
  needsCreditReview?: boolean;
  code: string;
  title: string;
  creditHours: number;
  category?: CourseCategory;
}

export interface Semester {
  number: number;
  courses: Course[];
  reportedCredits?: number;
}

export interface StudyPlan {
  department: string;
  departmentLabel: string;
  batch: string;
  batchLabel: string;
  totalCreditHours: number;
  semesters: Semester[];
  internship: {
    title: string;
    description: string;
    creditHours: number;
  };
  source: string;
}
