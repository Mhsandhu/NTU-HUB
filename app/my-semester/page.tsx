import type { Metadata } from "next";
import { MySemester } from "@/components/my-semester";

export const metadata: Metadata = {
  title: "My Semester",
  description: "Your NTU courses, weekly timetable and deadlines.",
};

export default function MySemesterPage() {
  return <MySemester />;
}
