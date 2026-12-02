import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";

interface ModuleCardProps {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  status: string;
  active?: boolean;
  tone?: "blue" | "violet" | "mint" | "amber";
}

export function ModuleCard({
  title,
  description,
  href,
  icon: Icon,
  status,
  active = false,
  tone = "blue",
}: ModuleCardProps) {
  const toneStyles = {
    blue: {
      card: "border-blue-100 from-blue-50/90 via-white to-white",
      icon: "bg-blue-100 text-blue-700",
      glow: "bg-blue-200/60",
    },
    violet: {
      card: "border-violet-100 from-violet-50/90 via-white to-white",
      icon: "bg-violet-100 text-violet-700",
      glow: "bg-violet-200/60",
    },
    mint: {
      card: "border-emerald-100 from-emerald-50/90 via-white to-white",
      icon: "bg-emerald-100 text-emerald-700",
      glow: "bg-emerald-200/60",
    },
    amber: {
      card: "border-amber-100 from-amber-50/90 via-white to-white",
      icon: "bg-amber-100 text-amber-700",
      glow: "bg-amber-200/60",
    },
  }[tone];

  return (
    <Link
      href={href}
      className={`group relative isolate flex min-h-[210px] flex-col overflow-hidden rounded-2xl border bg-gradient-to-br p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a51c30] sm:p-6 ${toneStyles.card}`}
    >
      <span
        className={`pointer-events-none absolute -right-10 -top-12 size-36 rounded-full blur-2xl ${toneStyles.glow}`}
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between">
        <span className={`grid size-11 place-items-center rounded-xl ${toneStyles.icon}`}>
          <Icon size={21} strokeWidth={1.8} />
        </span>
        <ArrowUpRight
          size={18}
          className="text-[#9A9AA0] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#a51c30]"
        />
      </div>
      <div className="relative mt-auto pt-8">
        <div className="mb-2 flex items-center gap-2">
          <h2 className="font-semibold tracking-tight text-[#1D1D1F]">{title}</h2>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              active
                ? "bg-blue-50 text-blue-700"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {status}
          </span>
        </div>
        <p className="text-sm leading-5 text-[#6E6E73]">{description}</p>
      </div>
    </Link>
  );
}
