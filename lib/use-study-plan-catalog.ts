"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getDepartmentsForPlans,
  studyPlans as bundledPlans,
} from "@/lib/studyPlans";
import { supabase } from "@/lib/supabase";
import type {
  Course,
  CourseCategory,
  Semester,
  StudyPlan,
} from "@/types/studyPlan";

export const STUDY_PLAN_CATALOG_CHANGED_EVENT =
  "ntu:study-plan-catalog-changed";

type CatalogState = {
  plans: StudyPlan[];
  departments: { id: string; label: string }[];
  isLoading: boolean;
  error: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCourseCategory(value: unknown): value is CourseCategory {
  return value === "lab" || value === "elective" || value === "non-credit";
}

function parseCourse(value: unknown): Course | null {
  if (!isRecord(value)) return null;
  const { code, title, creditHours, category } = value;
  const validCategory =
    category === undefined || isCourseCategory(category);

  if (
    typeof code !== "string" ||
    typeof title !== "string" ||
    typeof creditHours !== "number" ||
    !Number.isFinite(creditHours) ||
    creditHours < 0 ||
    !validCategory
  ) {
    return null;
  }

  return {
    code,
    title,
    creditHours,
    ...(typeof value.id === "string" ? {id: value.id} : {}),
    ...(Array.isArray(value.previousCodes) ? {previousCodes: value.previousCodes.filter((v): v is string => typeof v === "string")} : {}),
    ...(category === undefined ? {} : { category }),
  };
}

function parseSemesters(value: unknown): Semester[] | null {
  if (!Array.isArray(value)) return null;
  const semesters: Semester[] = [];

  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.number !== "number" ||
      !Number.isInteger(item.number) ||
      item.number < 1 ||
      item.number > 8 ||
      !Array.isArray(item.courses)
    ) {
      return null;
    }

    const courses = item.courses.map(parseCourse);
    if (courses.some((course) => course === null)) return null;
    semesters.push({
      number: item.number,
      courses: courses.filter((course): course is Course => course !== null),
    });
  }

  return semesters;
}

function parseInternship(
  value: unknown,
): StudyPlan["internship"] | null {
  if (
    !isRecord(value) ||
    typeof value.title !== "string" ||
    typeof value.description !== "string" ||
    typeof value.creditHours !== "number" ||
    !Number.isFinite(value.creditHours) ||
    value.creditHours < 0
  ) {
    return null;
  }

  return {
    title: value.title,
    description: value.description,
    creditHours: value.creditHours,
  };
}

function parseDepartments(value: unknown) {
  if (!Array.isArray(value)) return null;
  const departments = new Map<string, { label: string; isActive: boolean }>();

  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.code !== "string" ||
      typeof item.label !== "string" ||
      typeof item.is_active !== "boolean"
    ) {
      return null;
    }
    departments.set(item.code, {
      label: item.label,
      isActive: item.is_active,
    });
  }

  return departments;
}

function parsePlans(
  value: unknown,
  departments: Map<string, { label: string; isActive: boolean }>,
): { plans: StudyPlan[]; rowCount: number } | null {
  if (!Array.isArray(value)) return null;
  const plans: StudyPlan[] = [];

  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.department_code !== "string" ||
      typeof item.batch !== "string" ||
      typeof item.batch_label !== "string" ||
      typeof item.total_credit_hours !== "number" ||
      !Number.isFinite(item.total_credit_hours) ||
      item.total_credit_hours < 0 ||
      typeof item.source !== "string" ||
      typeof item.is_active !== "boolean"
    ) {
      return null;
    }

    const department = departments.get(item.department_code);
    const semesters = parseSemesters(item.semesters);
    const internship = parseInternship(item.internship);
    if (!department || !semesters || !internship) return null;

    if (item.is_active && department.isActive) {
      plans.push({
        department: item.department_code,
        departmentLabel: department.label,
        batch: item.batch,
        batchLabel: item.batch_label,
        totalCreditHours: item.total_credit_hours,
        semesters,
        internship,
        source: item.source,
      });
    }
  }

  return { plans, rowCount: value.length };
}

export function useStudyPlanCatalog(enabled = true) {
  const [state, setState] = useState<CatalogState>({
    plans: bundledPlans,
    departments: getDepartmentsForPlans(bundledPlans),
    isLoading: Boolean(supabase),
    error: "",
  });
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const refresh = () => setRefreshVersion((version) => version + 1);
    window.addEventListener(STUDY_PLAN_CATALOG_CHANGED_EVENT, refresh);
    return () =>
      window.removeEventListener(STUDY_PLAN_CATALOG_CHANGED_EVENT, refresh);
  }, []);

  const loadCatalog = useCallback(async () => {
    if (!supabase) {
      return;
    }

    try {
      const [departmentResult, planResult] = await Promise.all([
        supabase
          .from("study_plan_departments")
          .select("code,label,is_active")
          .order("label"),
        supabase
          .from("study_plans")
          .select(
            "department_code,batch,batch_label,total_credit_hours,semesters,internship,source,is_active",
          )
          .order("department_code")
          .order("batch"),
      ]);

      if (departmentResult.error) throw departmentResult.error;
      if (planResult.error) throw planResult.error;

      const departments = parseDepartments(departmentResult.data);
      const parsed = departments
        ? parsePlans(planResult.data, departments)
        : null;
      if (!departments || !parsed) {
        throw new Error("Study plan records have an unexpected format.");
      }

      // A managed department may intentionally have no plans after deletion.
      const plans = [
        ...bundledPlans.filter(plan => !departments.has(plan.department) &&
          !parsed.plans.some(row => row.department === plan.department && row.batch === plan.batch)),
        ...parsed.plans,
      ];
      const activeDepartments = Array.from(departments)
        .filter(([, department]) => department.isActive)
        .map(([id, department]) => ({ id, label: department.label }));
      const knownDepartments = new Set(
        activeDepartments.map((department) => department.id),
      );

      setState({
        plans,
        departments: [
          ...activeDepartments,
          ...getDepartmentsForPlans(plans).filter(
            (department) => !knownDepartments.has(department.id),
          ),
        ],
        isLoading: false,
        error: "",
      });
    } catch (error) {
      setState({
        plans: bundledPlans,
        departments: getDepartmentsForPlans(bundledPlans),
        isLoading: false,
        error:
          error instanceof Error
            ? `Could not load updated study plans: ${error.message}. Showing the bundled plan instead.`
            : "Could not load updated study plans. Showing the bundled plan instead.",
      });
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => void loadCatalog(), 0);
    return () => window.clearTimeout(timer);
  }, [enabled, loadCatalog, refreshVersion]);

  useEffect(() => {
    if (!enabled) return;
    let lastRefresh = 0;
    const refreshWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastRefresh < 1500) return;
      lastRefresh = now;
      void loadCatalog();
    };

    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshWhenVisible();
    }, 30_000);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.clearInterval(interval);
    };
  }, [enabled, loadCatalog]);

  return {
    ...state,
  };
}
