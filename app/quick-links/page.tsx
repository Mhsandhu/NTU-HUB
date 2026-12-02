import type { Metadata } from "next";
import { ArrowUpRight, CalendarClock, CalendarDays, ClipboardList, GraduationCap } from "lucide-react";

export const metadata: Metadata = {
  title: "Quick Links",
  description: "Open NTU Faisalabad’s academic calendar, class timetable, exam date sheet, and semester results.",
};

const links = [
  {
    title: "Academic Calendar",
    description: "Check semester dates and university milestones.",
    href: "https://www.ntu.edu.pk/academic-calendar.php",
    icon: CalendarDays,
  },
  {
    title: "Class Time Table",
    description: "Find the class schedule published by NTU.",
    href: "https://www.ntu.edu.pk/timetable.php",
    icon: CalendarClock,
  },
  {
    title: "Exam Date Sheet",
    description: "Check published exam dates and schedules.",
    href: "https://www.ntu.edu.pk/datesheet.php",
    icon: ClipboardList,
  },
  {
    title: "Semester Results",
    description: "Find semester results published by NTU.",
    href: "https://www.ntu.edu.pk/results.php",
    icon: GraduationCap,
  },
];

export default function QuickLinksPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12">
      <header className="portal-hero rounded-3xl px-6 py-9 text-white sm:px-9">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Quick Links</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-white/90 sm:text-base">
          Open academic schedules and results directly on the NTU Faisalabad website. Links open in a new tab.
        </p>
      </header>

      <ul aria-label="NTU academic links" className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
        {links.map(({ title, description, href, icon: Icon }) => (
          <li key={href} className="min-w-0">
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="hub-panel group flex h-full items-start gap-3 rounded-2xl p-4 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 sm:gap-4 sm:p-5"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f8e4e6] text-[#8f182a]">
                <Icon size={21} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold text-slate-900 group-hover:text-[#8f182a]">{title}</h2>
                <p className="mt-1 text-sm leading-5 text-slate-600">{description}</p>
              </div>
              <ArrowUpRight className="mt-0.5 shrink-0 text-[#8f182a]" size={18} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
