"use client";

import { LayoutGrid, List } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

type CourseView = "grid" | "list";

const desktopQuery = "(min-width: 640px)";

function subscribe(callback: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function isDesktop() {
  return window.matchMedia(desktopQuery).matches;
}

export function useCourseView() {
  const desktop = useSyncExternalStore(subscribe, isDesktop, () => false);
  const [selection, setSelection] = useState<CourseView>();
  return [selection ?? (desktop ? "grid" : "list"), setSelection] as const;
}

export function CourseViewToggle({
  view,
  onChange,
  label = "Course view",
}: {
  view: CourseView;
  onChange: (view: CourseView) => void;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1">
      {([
        { id: "grid", label: "Grid", Icon: LayoutGrid },
        { id: "list", label: "List", Icon: List },
      ] as const).map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => onChange(id)}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a51c30] ${
            view === id ? "bg-white text-[#8f182a] shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Icon size={15} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
