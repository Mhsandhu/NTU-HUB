import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  BookmarkCheck,
  Compass,
  type LucideIcon,
  Search,
} from "lucide-react";

interface PhasePreviewProps {
  phase: string;
  title: string;
  description: string;
  icon: LucideIcon;
  features: { title: string; description: string }[];
}

const featureIcons = [Search, BookOpen, BookmarkCheck];
const featureTones = [
  "bg-[#f8ecee] text-[#8f182a]",
  "bg-[#f7f2e8] text-[#80652e]",
  "bg-[#f8ecee] text-[#8f182a]",
];

export function PhasePreview({
  phase,
  title,
  description,
  icon: Icon,
  features,
}: PhasePreviewProps) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-24 pt-7 md:pb-14 sm:px-6 sm:pt-10 lg:px-8">
      <section className="portal-hero relative overflow-hidden rounded-[26px] border border-[#761626] px-5 py-9 text-white sm:px-10 sm:py-12">
        <div className="pointer-events-none absolute -right-20 -top-32 size-80 rounded-full border border-[#ead7aa]/15" />
        <div className="pointer-events-none absolute -right-4 -top-16 size-56 rounded-full border border-[#ead7aa]/10" />
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute -right-5 top-8 hidden size-52 text-white/[0.045] lg:block"
          strokeWidth={0.75}
        />
        <div className="relative z-10 flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#ead7aa]/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#f4e7c7]">
              <Compass size={14} /> Coming in {phase}
            </span>
            <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
              {title}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/80 sm:text-base">
              {description}
            </p>
            <Link
              href="/study-plan"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#ead7aa] px-4 text-sm font-semibold text-[#52111b] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Explore the study plan <ArrowRight size={16} />
            </Link>
          </div>
          <div className="relative flex size-28 shrink-0 items-center justify-center self-center rounded-[28px] border border-white/15 bg-white/10 shadow-inner shadow-white/10 backdrop-blur-md sm:size-32">
            <span className="absolute inset-2 rounded-[22px] border border-white/10" />
            <Icon size={42} strokeWidth={1.4} className="text-white" />
          </div>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-4 text-xl font-semibold tracking-tight text-slate-900">Planned features</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {features.map((feature, index) => {
            const FeatureIcon = featureIcons[index % featureIcons.length];
            return (
              <article
                key={feature.title}
                className="hub-panel group relative isolate overflow-hidden rounded-2xl p-5 shadow-[0_8px_24px_rgba(74,13,24,0.045)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_34px_rgba(74,13,24,0.09)]"
              >
                <FeatureIcon
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-3 -top-3 z-0 size-28 text-[#8f182a]/[0.06] transition-transform duration-300 group-hover:rotate-6 group-hover:scale-105"
                  strokeWidth={0.8}
                />
                <span
                  className={`relative z-10 grid size-10 place-items-center rounded-xl ${featureTones[index % featureTones.length]}`}
                >
                  <FeatureIcon size={19} />
                </span>
                <h3 className="relative z-10 mt-4 font-semibold text-slate-900">
                  {feature.title}
                </h3>
                <p className="relative z-10 mt-1 text-sm leading-5 text-slate-500">
                  {feature.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
