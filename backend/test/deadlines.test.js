const test = require("node:test");
const assert = require("node:assert/strict");
const {
  addWorkingDays,
  collegeDate,
  collegeHour,
  deadlineState,
  isDateString,
} = require("../src/utils/deadlines");

test("dates and hours are taken in college time (Bishkek, UTC+6)", () => {
  assert.equal(collegeDate(new Date("2026-12-01T19:30:00.000Z")), "2026-12-02");
  assert.equal(collegeDate(new Date("2026-12-01T17:59:00.000Z")), "2026-12-01");
  assert.equal(collegeHour(new Date("2026-12-01T03:00:00.000Z")), 9);
});

test("working days skip Saturday and Sunday", () => {
  assert.equal(addWorkingDays("2026-12-01", 3), "2026-12-04"); // Tuesday → Friday
  assert.equal(addWorkingDays("2026-12-03", 3), "2026-12-08"); // Thursday → Tuesday
  assert.equal(addWorkingDays("2026-12-05", 1), "2026-12-07"); // Saturday → Monday
  assert.equal(addWorkingDays("2026-12-31", 1), "2027-01-01");
});

test("deadline state: soon a day before, then today, then overdue; nothing once done", () => {
  assert.equal(deadlineState("2026-12-05", "2026-12-01"), "ok");
  assert.equal(deadlineState("2026-12-05", "2026-12-04"), "soon");
  assert.equal(deadlineState("2026-12-05", "2026-12-05"), "today");
  assert.equal(deadlineState("2026-12-05", "2026-12-06"), "overdue");
  assert.equal(deadlineState("2026-12-05", "2026-12-06", { done: true }), null);
  assert.equal(deadlineState("", "2026-12-06"), null);
});

test("only real calendar dates are accepted", () => {
  assert.equal(isDateString("2026-12-05"), true);
  assert.equal(isDateString("2026-02-30"), false);
  assert.equal(isDateString("05.12.2026"), false);
  assert.equal(isDateString(""), false);
});
