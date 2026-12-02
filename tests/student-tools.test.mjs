import assert from "node:assert/strict";
import test from "node:test";
import { campusToday, classesForDay, readPlanner, saveEntry } from "../lib/semester-planner.ts";
import { calculateFinalMarkNeeded } from "../lib/grading.ts";
import { getCourseLinks } from "../lib/course-links.ts";

test("uses the campus date near midnight, regardless of the browser timezone", () => {
  assert.deepEqual(campusToday(new Date("2026-11-29T20:00:00Z")), { day: "Monday", date: "2026-11-30" });
});

test("planner entries survive storage and timetable sorts only the selected weekday", () => {
  const early = { id: "1", title: "Physics", day: "Monday", start: "08:00", end: "09:00", location: "Lab" };
  const late = { ...early, id: "2", title: "Calculus", start: "11:00", end: "12:00" };
  const deadline = { id: "4", title: "Quiz", date: "2026-12-01", kind: "Quiz", done: false };
  const stored = readPlanner(JSON.stringify({
    classes: [late, { ...early, id: "3", day: "Tuesday" }, early],
    deadlines: saveEntry([deadline], { ...deadline, done: true }),
  }));
  assert.deepEqual(classesForDay(stored.classes, "Monday"), [early, late]);
  assert.deepEqual(stored.deadlines, [{ ...deadline, done: true }]);
  assert.throws(() => readPlanner('{"classes":[]}'));
});

test("final planner handles reachable, already earned and impossible grades", () => {
  assert.equal(calculateFinalMarkNeeded(48, 40, 85), 92.5);
  assert.equal(calculateFinalMarkNeeded(55, 40, 40), 0);
  assert.ok(calculateFinalMarkNeeded(20, 40, 85) > 100);
  assert.equal(calculateFinalMarkNeeded(61, 40, 85), null);
  assert.equal(calculateFinalMarkNeeded(50, 0, 85), null);
});

test("course shortcuts include stable course identifiers and aliases", () => {
  const plan = { department: "bscs", batch: "2023-27" };
  const course = { id: "stable", code: "CS-2001", previousCodes: ["CS-1001"] };
  const links = getCourseLinks(plan, 2, course, 4);
  const marks = new URL(links.marks, "http://localhost").searchParams;
  const papers = new URL(links.papers, "http://localhost").searchParams;
  assert.equal(marks.get("course"), "stable");
  assert.equal(marks.get("semester"), "2");
  assert.equal(papers.get("courseId"), "stable");
  assert.deepEqual(JSON.parse(papers.get("aliases")), ["CS-1001"]);
});

test("semester planner keeps old entries visible and filters entries for other terms", async () => {
  const { entriesForSemester } = await import("../lib/semester-planner.ts");
  const shared = { id: "legacy" };
  const current = { id: "current", semesterKey: "cs/2023/7" };
  const past = { id: "past", semesterKey: "cs/2023/6" };
  assert.deepEqual(entriesForSemester([shared, current, past], "cs/2023/7"), [shared, current]);
});

test("timetable detects same-day overlaps without blocking adjacent classes or the edited entry", async () => {
  const { findClassConflict } = await import("../lib/semester-planner.ts");
  const existing = { id: "1", day: "Monday", start: "09:00", end: "10:00" };
  const overlap = { id: "2", day: "Monday", start: "09:50", end: "10:20" };
  assert.equal(findClassConflict([existing], overlap), existing);
  assert.equal(findClassConflict([existing], { ...overlap, start: "10:00" }), undefined);
  assert.equal(findClassConflict([existing], { ...overlap, day: "Tuesday" }), undefined);
  assert.equal(findClassConflict([existing], { ...overlap, id: "1" }), undefined);
});

test("sign-in preserves student links and keeps admin and external destinations separate", async () => {
  const { getSafeAdminNext, getSafeStudentNext } = await import("../lib/admin-access.ts");
  const next = "/past-papers?course=CS-1001&department=bscs";
  assert.equal(getSafeStudentNext(next), next);
  assert.equal(getSafeStudentNext("/admin?resource=1"), null);
  assert.equal(getSafeAdminNext(next), null);
  assert.equal(getSafeStudentNext("//example.com/past-papers"), null);
  assert.equal(getSafeStudentNext("https://example.com/study-plan"), null);
  assert.equal(getSafeAdminNext("/admin?resource=1"), "/admin?resource=1");
});

test("next class skips finished classes and wraps to next week", async () => {
  const { nextScheduledClass } = await import("../lib/semester-planner.ts");
  const early = { id: "1", day: "Monday", start: "09:00", end: "10:00" };
  const late = { id: "2", day: "Monday", start: "12:00", end: "13:00" };
  assert.deepEqual(nextScheduledClass([early, late], "Monday", "10:00"), { entry: late, daysUntil: 0, inProgress: false });
  assert.deepEqual(nextScheduledClass([early], "Monday", "09:30"), { entry: early, daysUntil: 0, inProgress: true });
  assert.deepEqual(nextScheduledClass([early], "Monday", "10:00"), { entry: early, daysUntil: 7, inProgress: false });
  assert.equal(nextScheduledClass([], "Monday", "10:00"), undefined);
});

test("Drive resource links allow shared files and folders and preserve resource keys", async () => {
  const { getGoogleDriveUrl } = await import("../lib/google-drive-url.ts");
  const file = "https://drive.google.com/file/d/FILE_123/view?usp=sharing&resourcekey=0-key";
  const folder = "https://drive.google.com/drive/u/0/folders/FOLDER-123?usp=sharing";
  assert.equal(getGoogleDriveUrl("  " + file + "  "), file);
  assert.equal(getGoogleDriveUrl(folder), folder);
  assert.equal(getGoogleDriveUrl("https://drive.google.com/open?usp=sharing&id=FILE_123"), "https://drive.google.com/open?id=FILE_123&usp=sharing");
  assert.equal(getGoogleDriveUrl("https://drive.google.com.evil.example/file/d/FILE_123/view"), null);
  assert.equal(getGoogleDriveUrl("https://drive.google.com/open?next=https://example.com"), null);
  assert.equal(getGoogleDriveUrl("https://drive.google.com/drive/my-drive"), null);
  assert.equal(getGoogleDriveUrl("javascript:alert(1)"), null);
});

test("course resource links include only collections for the same department, batch and semester", async () => {
  const { matchesCourseResources, resourceAudience } = await import("../lib/resource-collections.ts");
  const context = { department: "bscs", batch: "2026", semester: 2, id: "course-2", codes: ["CS-1001"] };
  const semesterPack = { department_code: "bscs", scope: "semester", target_batch: "2026", semester: 2 };
  const batchPack = { ...semesterPack, scope: "batch", semester: null };
  assert.equal(matchesCourseResources(semesterPack, context), true);
  assert.equal(matchesCourseResources(batchPack, context), true);
  assert.equal(matchesCourseResources({ ...semesterPack, semester: 3 }, context), false);
  assert.equal(matchesCourseResources({ ...batchPack, target_batch: "2025" }, context), false);
  assert.equal(matchesCourseResources({ ...batchPack, department_code: "bsse" }, context), false);
  assert.equal(matchesCourseResources({ department_code: "bscs", course_code: "CS-1001" }, context), true);
  assert.equal(matchesCourseResources({ department_code: "bscs", course_code: "CS-1001", course_id: "other" }, context), false);
  assert.equal(resourceAudience(batchPack), "Batch 2026");
});

test("resource issue reports require a message for Other and ignore supplied reporter emails", async () => {
  const { parseResourceReport } = await import("../lib/resource-reports.ts");
  const resourceId = "10000000-0000-4000-8000-000000000001";
  assert.equal(parseResourceReport({ resourceId, reason: "Other", details: "   " }), null);
  assert.equal(parseResourceReport({ resourceId, reason: "Other", details: "a".repeat(1001) }), null);
  assert.equal(parseResourceReport({ resourceId, reason: "Unknown", details: "A message" }), null);
  assert.deepEqual(parseResourceReport({ resourceId, reason: "Other", details: "  Link needs access  ", reporterEmail: "other@example.com" }),
    { resourceId, reason: "Other", details: "Link needs access" });
  assert.deepEqual(parseResourceReport({ resourceId, reason: "Wrong course", details: "" }),
    { resourceId, reason: "Wrong course", details: "" });
});

test("GPA assessment marks require all three components and enforce the 30/40/30 limits", async () => {
  const { evaluateCourse } = await import("../lib/gpa.ts");
  const course = { code: "CS-1001", title: "Programming", creditHours: 3 };
  assert.equal(evaluateCourse(course, { mid: "25", final: "35", sessional: "28" }).score, 88);
  assert.equal(evaluateCourse(course, { mid: "0", final: "0", sessional: "0" }).score, 0);
  assert.equal(evaluateCourse(course, { mid: "25", final: "35" }).complete, false);
  assert.match(evaluateCourse(course, { mid: "31", final: "35", sessional: "28" }).issue, /Mid.*30/);
  assert.match(evaluateCourse(course, { mid: "25", final: "41", sessional: "28" }).issue, /Final.*40/);
  assert.match(evaluateCourse(course, { mid: "25", final: "35", sessional: "31" }).issue, /Sessional.*30/);
  assert.equal(evaluateCourse({ ...course, category: "lab" }, { total: "92" }).score, 92);
});
