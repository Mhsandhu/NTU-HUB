import Image from "next/image";

export function NtuBrand({
  light = false,
  compact = false,
}: {
  light?: boolean;
  compact?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-3">
      <span
        className={`relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border bg-white p-0.5 ${
          light
            ? "border-white/30 shadow-lg shadow-[#4a0d18]/25"
            : "border-[#e5e5ea] shadow-sm"
        }`}
      >
        <Image
          src="/ntu-mark.png"
          alt=""
          width={36}
          height={36}
          className="size-full object-contain"
          priority
        />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`text-[16px] font-semibold tracking-[-0.035em] ${
            light ? "text-white" : "text-[#292326]"
          }`}
        >
          NTU <span className={light ? "text-[#ead7aa]" : "text-[#a51c30]"}>Hub</span>
        </span>
        {!compact && (
          <span
            className={`mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] ${
              light ? "text-white/65" : "text-slate-500"
            }`}
          >
            Student portal
          </span>
        )}
      </span>
    </span>
  );
}
