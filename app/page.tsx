import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, BookOpen, Calculator, Files, MapPin } from "lucide-react";
import { AuthErrorNotice } from "@/components/auth-error-notice";
import { SemesterEntry } from "@/components/semester-entry";
import campusPhoto from "@/public/ntu-campus.jpg";

const modules = [
  {
    title: "Study Plan",
    href: "/study-plan",
    detail: "Explore your courses and credit hours by semester.",
    icon: BookOpen,
    tone: "from-[#faf0f2] border-[#ead6dc] text-[#8a2440] [&_span[data-icon]]:bg-[#8a2440]",
  },
  {
    title: "GPA Calculator",
    href: "/gpa-calculator",
    detail: "Calculate your GPA and plan your next grade target.",
    icon: Calculator,
    tone: "from-[#edf5f0] border-[#d4e5dc] text-[#275b47] [&_span[data-icon]]:bg-[#275b47]",
  },
  {
    title: "Past Papers",
    href: "/past-papers",
    detail: "Find exam papers and notes for your courses.",
    icon: Files,
    tone: "from-[#fbf3e7] border-[#ebdfcc] text-[#805020] [&_span[data-icon]]:bg-[#805020]",
  },
  {
    title: "Lost & Found",
    href: "/lost-and-found",
    detail: "Campus lost-item board coming soon.",
    icon: MapPin,
    tone: "from-[#f1eff8] border-[#e1dcec] text-[#594681] [&_span[data-icon]]:bg-[#594681]",
  },
];

export default function Home() {
  return (
    <main className="bg-[#fcfbf8] text-[#2e2427]">
      <section aria-labelledby="landing-title" className="relative isolate flex min-h-[26rem] items-center overflow-hidden bg-[#302724] text-white sm:min-h-[31rem] lg:min-h-[36rem]">
        <Image
          src={campusPhoto}
          alt="National Textile University Faisalabad campus"
          fill
          loading="eager"
          fetchPriority="high"
          sizes="100vw"
          className="-z-20 object-cover object-[42%_center] lg:object-center"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-black/55 md:bg-transparent md:bg-linear-to-r md:from-black/75 md:via-black/52 md:to-black/20" />
        <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
          <p className="text-sm font-medium text-white/90 sm:text-base">National Textile University</p>
          <h1 id="landing-title" className="mt-3 max-w-3xl text-balance font-sans text-[clamp(2.65rem,6.8vw,5.75rem)] font-semibold leading-[1.04] tracking-[-0.055em]">
            NTU Student Hub
          </h1>
          <p className="mt-4 max-w-lg text-pretty text-base leading-7 text-white/90 sm:text-lg">
            Plan your semester, track your grades, and find past papers for your courses.
          </p>
          <div className="mt-7">
            <SemesterEntry />
          </div>
          <Suspense fallback={null}><AuthErrorNotice /></Suspense>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <section id="student-tools" aria-labelledby="student-tools-title" className="scroll-mt-24 pb-14 pt-8 sm:pt-10">
          <h2 id="student-tools-title" className="mb-5 text-2xl font-semibold tracking-tight text-[#2e2427]">Student tools</h2>
          <ul className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4 lg:gap-4">
            {modules.map(({ title, href, detail, icon: Icon, tone }) => (
              <li key={href} className="min-w-0">
                <Link href={href} className={`group flex h-full min-h-44 flex-col rounded-2xl border bg-linear-to-br to-white to-85% p-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition motion-safe:hover:-translate-y-1 sm:p-5 ${tone}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span data-icon className="grid size-11 shrink-0 place-items-center rounded-xl text-white shadow-sm">
                      <Icon size={21} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className="grid size-8 shrink-0 place-items-center rounded-full border border-current/20 bg-white/60 transition-colors group-hover:bg-white" aria-hidden="true">
                      <ArrowUpRight size={15} />
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold tracking-tight text-[#2e2427] sm:text-lg">{title}</h3>
                  <p className="mt-1 text-sm leading-5 text-[#65595b]">{detail}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
