import type { Course, CourseCategory, Semester } from "@/types/studyPlan";

export type StudyPlanPdfExtraction = {
  semesters: Semester[];
  internship: {
    title: string;
    description: string;
    creditHours: number;
  };
  courseCount: number;
  warnings: string[];
};

const semesterNames: Record<string, number> = {
  first: 1,
  i: 1,
  second: 2,
  ii: 2,
  third: 3,
  iii: 3,
  fourth: 4,
  iv: 4,
  fifth: 5,
  v: 5,
  sixth: 6,
  vi: 6,
  seventh: 7,
  vii: 7,
  eight: 8,
  eighth: 8,
  viii: 8,
};

const semesterToken =
  "(?:1st|2nd|3rd|4th|5th|6th|7th|8th|first|second|third|fourth|fifth|sixth|seventh|eighth|eight|i{1,3}|iv|v|vi{0,2}|vii|viii|[1-8])";

function semesterNumberFromToken(token: string): number | undefined {
  const normalized = token.toLowerCase();
  if (/^[1-8]/.test(normalized)) return Number.parseInt(normalized, 10);
  return semesterNames[normalized];
}

function findSemesterNumber(line: string): number | undefined {
  const tokenBefore = new RegExp(
    `\\b(?:semester|sem\\.?|term)\\s*(?:no\\.?\\s*)?[-:–]?\\s*(${semesterToken})\\b`,
    "i",
  ).exec(line);
  const tokenAfter = new RegExp(
    `\\b(${semesterToken})\\s+(?:semester|sem\\.?|term)\\b`,
    "i",
  ).exec(line);
  const match = tokenBefore ?? tokenAfter;
  return match ? semesterNumberFromToken(match[1]) : undefined;
}

function findCourseCode(line: string) {
  return /\b([A-Z]{2,6})(?:\s*[-\u2013\u2014]\s*|\s+)((?:\d{3,5}(?:X{3,4})?|\dX{3,4}|X{3,4})[A-Z]?)\b|\b([A-Z]{2,6})(\d{3,5}[A-Z]?)\b/.exec(line);
}

function trailingCreditSuffix(text: string) {
  const cleanText = text.replace(/\s+(?:cr\.?|credit hours?)\s*$/i, "").trim();
  const breakdown =
    /(\d+(?:\.\d+)?)\s*\(\s*\d+(?:\.\d+)?\s*[-+/]\s*\d+(?:\.\d+)?\s*\)\s*$/.exec(
      cleanText,
    );
  if (breakdown && breakdown.index !== undefined) {
    return {
      title: cleanText.slice(0, breakdown.index).trim(),
      creditHours: Number(breakdown[1]),
    };
  }

  const suffix =
    /((?:\s+\d+(?:\.\d+)?(?:\s*\(\s*\d+(?:\.\d+)?\s*[-+/]\s*\d+(?:\.\d+)?\s*\))?){1,5})\s*$/.exec(
      cleanText,
    );
  if (!suffix) return undefined;

  const values = suffix[1].match(/\d+(?:\.\d+)?/g);
  if (!values?.length) return undefined;
  return {
    title: cleanText.slice(0, suffix.index).trim(),
    creditHours: Number(values[values.length - 1]),
  };
}

function categoryFromText(
  text: string,
  creditHours: number,
  hasCreditHours: boolean,
): CourseCategory | undefined {
  if (
    (hasCreditHours && creditHours === 0) ||
    /\bnon[\s-]?credit\b/i.test(text)
  ) {
    return "non-credit";
  }
  if (/\belective\b/i.test(text)) return "elective";
  if (/\b(lab|laboratory|practical)\b/i.test(text)) return "lab";
  return undefined;
}

function createCourse(line: string): Course | undefined {
  const codeMatch = findCourseCode(line);
  if (!codeMatch || codeMatch.index === undefined) return undefined;

  const prefix = codeMatch[1] ?? codeMatch[3];
  const suffix = codeMatch[2] ?? codeMatch[4];
  if (!prefix || !suffix) return undefined;
  const code = `${prefix}-${suffix}`;
  const afterCode = line.slice(codeMatch.index + codeMatch[0].length).trim();
  const creditSuffix = trailingCreditSuffix(afterCode);
  const title = (creditSuffix?.title ?? afterCode)
    .replace(/^[\s:–—-]+|[\s:–—-]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!title) return undefined;

  const creditHours = creditSuffix?.creditHours ?? 0;
  const category = categoryFromText(
    `${line} ${title}`,
    creditHours,
    Boolean(creditSuffix),
  );
  return {
    code,
    title,
    creditHours,
    ...(!creditSuffix ? { needsCreditReview: true } : {}),
    ...(category ? { category } : {}),
  };
}

export function parseStudyPlanPdfText(text: string): StudyPlanPdfExtraction {
  const semesters: Semester[] = Array.from({ length: 8 }, (_, index) => ({
    number: index + 1,
    courses: [],
  }));
  const warnings = new Set<string>();
  const internship = {
    title: "Industrial Internship",
    description: "",
    creditHours: 0,
  };
  let currentSemester: number | undefined;
  let courseCount = 0;
  let rowsWithoutSemester = 0;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;

    const detectedSemester = findSemesterNumber(line);
    if (detectedSemester) currentSemester = detectedSemester;

    if (
      /\b(internship|industrial training)\b/i.test(line) &&
      !findCourseCode(line)
    ) {
      const credit = trailingCreditSuffix(line);
      if (credit) internship.creditHours = credit.creditHours;
      continue;
    }

    const total = /^total(?:\s+credit(?:s| hours?)?)?\s*[:=-]?\s*(\d+(?:\.\d+)?)$/i.exec(line);
    if (currentSemester && total) semesters[currentSemester - 1].reportedCredits = Number(total[1]);
    const course = createCourse(line);
    if (!course) continue;
    if (!currentSemester) {
      rowsWithoutSemester += 1;
      continue;
    }

    semesters[currentSemester - 1].courses.push(course);
    courseCount += 1;
    if (course.creditHours === 0 && course.category !== "non-credit") {
      warnings.add(
        `Credit hours could not be confidently read for ${course.code} ${course.title}.`,
      );
    }
  }

  if (rowsWithoutSemester) {
    warnings.add(
      `${rowsWithoutSemester} course row(s) were skipped because their semester could not be identified.`,
    );
  }
  if (!courseCount) {
    throw new Error(
      "No course rows were detected. Use a text-based PDF with semester headings, course codes, and credit hours.",
    );
  }

  return {
    semesters,
    internship,
    courseCount,
    warnings: Array.from(warnings),
  };
}
