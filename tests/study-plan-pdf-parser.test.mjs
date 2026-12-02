import assert from "node:assert/strict";
import test from "node:test";
import { parseStudyPlanPdfText } from "../lib/study-plan-pdf-parser.ts";

test("extracts course rows, credits, categories, and semester headings", () => {
  const result = parseStudyPlanPdfText(
    [
      "SEMESTER 1",
      "COC-1075 Programming Fundamentals 3 0 3",
      "COC-1075L Programming Fundamentals Lab 1 (0-3)",
      "QT-1001 Translation of Al-Quran 0 0 0",
      "SEMESTER II",
      "CS1075 Introduction to ICT 2 (2-0)",
    ].join("\n"),
  );

  assert.equal(result.courseCount, 4);
  assert.deepEqual(result.semesters[0].courses[0], {
    code: "COC-1075",
    title: "Programming Fundamentals",
    creditHours: 3,
  });
  assert.equal(result.semesters[0].courses[1].creditHours, 1);
  assert.equal(result.semesters[0].courses[2].category, "non-credit");
  assert.equal(result.semesters[1].courses[0].code, "CS-1075");
  assert.equal(result.semesters[1].courses[0].creditHours, 2);
  assert.deepEqual(result.warnings, []);
});

test("warns when a detected course row has no readable credits", () => {
  const result = parseStudyPlanPdfText(
    "Semester 1\nCOC-1075 Programming Fundamentals",
  );

  assert.equal(result.semesters[0].courses[0].creditHours, 0);
  assert.equal(result.semesters[0].courses[0].category, undefined);
  assert.equal(result.warnings.length, 1);
});

test("rejects text with no detectable course rows", () => {
  assert.throws(
    () => parseStudyPlanPdfText("This PDF contains no selectable course rows."),
    /No course rows were detected/,
  );
});

test("reads adjacent semester tables and wrapped titles by their page coordinates", async () => {
  const { getPageLines } = await import("../lib/pdf-table-layout.ts");
  const cell = (str, x, y) => ({ str, transform: [8, 0, 0, 8, x, y] });
  const lines = getPageLines([
    cell("Third Semester", 25, 90), cell("Eight Semester", 175, 90),
    cell("Code", 0, 76), cell("Code", 150, 76),
    cell("CS 2001", 0, 60), cell("Assembly", 45, 63),
    cell("Language", 45, 57), cell("2", 135, 60),
    cell("CS-4001", 150, 60), cell("Project", 198, 60), cell("4", 276, 60),
  ]);
  const plan = parseStudyPlanPdfText(lines.join("\n"));
  assert.deepEqual(plan.semesters[2].courses, [{code:"CS-2001",title:"Assembly Language",creditHours:2}]);
  assert.deepEqual(plan.semesters[7].courses, [{code:"CS-4001",title:"Project",creditHours:4}]);
});

test("reads credits followed by a theory plus practical breakdown", () => {
  const plan = parseStudyPlanPdfText("Semester IV\nCSC-2100 Computer Networks 4 (3+1)");
  assert.equal(plan.semesters[3].courses[0].creditHours, 4);
  assert.equal(plan.semesters[3].courses[0].title, "Computer Networks");
});

test("flags missing credits while keeping explicit zero and the PDF semester total", () => {
  const { semesters } = parseStudyPlanPdfText("Semester 1\nCS-1000 Introduction\nCS-1001 Seminar 0\nTotal 3");
  assert.equal(semesters[0].reportedCredits, 3);
  assert.equal(semesters[0].courses[0].needsCreditReview, true);
  assert.equal(semesters[0].courses[1].needsCreditReview, undefined);
});

test("reimport keeps identities through reordering and a corrected code", async () => {
  const { compareImport, identifyCourses } = await import("../lib/course-identity.ts");
  const old = identifyCourses([{number:1,courses:[
    {code:"CS-101",title:"Networks",creditHours:3},
    {code:"CS-102",title:"Algorithms",creditHours:4},
  ]}],"cs","2024");
  const updated = compareImport(old,[{number:1,courses:[
    {code:"CS-202",title:"Algorithms",creditHours:3},
    {code:"CS-101",title:"Networks",creditHours:3},
  ]}]);
  assert.deepEqual(updated.semesters[0].courses.map(c=>c.id),["cs-2024-1-1","cs-2024-1-0"]);
  assert.deepEqual(updated.semesters[0].courses[0].previousCodes,["CS-102"]);
  assert.equal(updated.changes.length,1);
});
