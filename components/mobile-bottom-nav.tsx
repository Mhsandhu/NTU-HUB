"use client";

import Link from "next/link";
import { CalendarDays, Calculator, FileText, MapPin, PanelsTopLeft } from "lucide-react";
import { usePathname } from "next/navigation";

const links = [
  { label: "Semester", href: "/my-semester", icon: CalendarDays },
  { label: "Study Plan", href: "/study-plan", icon: PanelsTopLeft },
  { label: "Papers", href: "/past-papers", icon: FileText },
  { label: "GPA", href: "/gpa-calculator", icon: Calculator },
  { label: "Lost & Found", href: "/lost-and-found", icon: MapPin },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  if (pathname === "/" || pathname === "/quick-links") return null;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e8e3e1] bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-8px_24px_rgba(61,23,30,0.08)] backdrop-blur-xl md:hidden"
      aria-label="Mobile navigation"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {links.map(({ label, href, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition focus-visible:outline-2 focus-visible:outline-[#a51c30] ${
                  isActive ? "text-[#8f182a]" : "text-[#6E6E73] hover:text-[#a51c30]"
                }`}
              >
                <span
                  className={`grid size-7 place-items-center rounded-lg transition ${
                    isActive ? "bg-[#f8ecee]" : "bg-transparent"
                  }`}
                >
                  <Icon
                    size={18}
                    strokeWidth={isActive ? 2.2 : 1.8}
                    aria-hidden="true"
                  />
                </span>
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
