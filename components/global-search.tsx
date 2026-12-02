"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAllCourses, type StudyPlanCourse } from "@/lib/studyPlans";
import { useStudyPlanCatalog } from "@/lib/use-study-plan-catalog";

export function GlobalSearch() {
  const pathname = usePathname();
  return <GlobalSearchDialog key={pathname} />;
}

function GlobalSearchDialog() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const { plans } = useStudyPlanCatalog(isOpen);
  const allCourses = useMemo(() => getAllCourses(plans), [plans]);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const close = useCallback(() => {
    setIsOpen(false);
    setActiveIndex(0);
    setQuery("");
    setDebouncedQuery("");
  }, []);

  const open = useCallback(() => {
    setIsOpen(true);
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timeout = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [isOpen, query]);

  const results = useMemo(() => {
    const normalized = debouncedQuery.toLowerCase();
    if (!normalized) return [];

    return allCourses
      .filter(
        (course) =>
          course.code.toLowerCase().includes(normalized) ||
          course.title.toLowerCase().includes(normalized),
      )
      .slice(0, 8);
  }, [allCourses, debouncedQuery]);

  const goToCourse = useCallback((course: StudyPlanCourse) => {
    close();
    const params = new URLSearchParams({
      department: course.department,
      batch: course.batch,
      semester: String(course.semester),
      courseIndex: String(course.courseIndex),
      course: course.code,
      ...(course.id ? { courseId:course.id } : {}),
    });
    router.push(
      `/study-plan?${params.toString()}`,
    );
  }, [close, router]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        open();
      } else if (event.key === "Escape") {
        close();
      } else if (isOpen && event.key === "ArrowDown") {
        event.preventDefault();
        if (results.length) {
          setActiveIndex((index) => Math.min(index + 1, results.length - 1));
        }
      } else if (isOpen && event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((index) => Math.max(0, index - 1));
      } else if (isOpen && event.key === "Enter") {
        event.preventDefault();
        const target = results[activeIndex];
        if (target) goToCourse(target);
      }
    };
    const handleOpen = () => open();

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("ntu:open-search", handleOpen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("ntu:open-search", handleOpen);
    };
  }, [activeIndex, close, goToCourse, isOpen, open, results]);


  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#3d111b]/40 px-4 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search NTU courses"
            className="w-full max-w-2xl overflow-hidden rounded-[22px] border border-white/80 bg-gradient-to-br from-white via-white to-blue-50/60 shadow-2xl shadow-slate-950/20"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            <div className="flex items-center gap-3 border-b border-blue-100/80 bg-white/80 px-5">
              <Search size={20} className="shrink-0 text-[#a51c30]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Search by course code or title..."
                className="h-16 min-w-0 flex-1 bg-transparent text-base text-[#1D1D1F] outline-none placeholder:text-[#9A9AA0]"
                aria-label="Search courses by code or title"
                aria-controls="course-search-results"
              />
              <button
                type="button"
                onClick={close}
                className="rounded-lg p-2 text-[#6E6E73] transition hover:bg-[#F5F5F7]"
                aria-label="Close search"
              >
                <X size={18} />
              </button>
            </div>
            <div
              id="course-search-results"
              className="max-h-[min(60vh,480px)] overflow-y-auto p-2"
            >
              {!debouncedQuery ? (
                <p className="px-4 py-8 text-center text-sm text-[#6E6E73]">
                  Search courses across all available study plans.
                </p>
              ) : results.length ? (
                results.map((course, index) => (
                  <button
                    key={`${course.department}-${course.batch}-${course.semester}-${course.courseIndex}`}
                    type="button"
                    onClick={() => goToCourse(course)}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={`flex w-full items-center justify-between gap-4 rounded-xl px-4 py-3 text-left transition ${
                      activeIndex === index
                          ? "bg-blue-50"
                          : "hover:bg-blue-50/70"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-[#1D1D1F]">
                        {course.title}
                      </span>
                      <span className="mt-1 block font-mono text-xs text-[#6E6E73]">
                        {course.code} · Semester {course.semester}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800">
                      {course.creditHours} Cr
                    </span>
                  </button>
                ))
              ) : (
                <p className="px-4 py-8 text-center text-sm text-[#6E6E73]">
                  No courses found for “{debouncedQuery}”.
                </p>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-[#E5E5EA] px-4 py-3 text-xs text-[#6E6E73]">
              <span>Search course codes and titles</span>
              <span className="flex items-center gap-3">
                <span className="hidden items-center gap-1 sm:flex">
                  <ArrowUp size={13} />
                  <ArrowDown size={13} />
                  navigate
                </span>
                <span className="flex items-center gap-1">
                  <CornerDownLeft size={13} /> open
                </span>
                <kbd className="rounded border border-[#E5E5EA] px-1.5 py-0.5">
                  esc
                </kbd>
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
