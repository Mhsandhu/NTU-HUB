"use client";

import { Search } from "lucide-react";

export function SearchLauncher() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("ntu:open-search"))}
      className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#E5E5EA] bg-white px-2.5 text-sm text-[#6E6E73] shadow-sm transition hover:border-[#a51c30]/40 hover:text-[#1D1D1F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a51c30] sm:px-3"
    >
      <Search size={17} aria-hidden="true" className="hidden shrink-0 min-[375px]:block" />
      Search
    </button>
  );
}
