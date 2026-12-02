const { COLLEGE_TIME_ZONE } = require("./signatureStamp");

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Days a request may wait for the director before it is overdue. */
const REQUEST_REVIEW_WORKING_DAYS = 3;

function parts(now, options) {
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: COLLEGE_TIME_ZONE, hourCycle: "h23", ...options })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
}

/** Today in college time as "YYYY-MM-DD", the format due dates are stored in. */
function collegeDate(now = new Date()) {
  const { year, month, day } = parts(now, { year: "numeric", month: "2-digit", day: "2-digit" });
  return `${year}-${month}-${day}`;
}

/** The hour (0–23) in college time; reminders wait for the working day to start. */
function collegeHour(now = new Date()) {
  return Number(parts(now, { hour: "2-digit" }).hour);
}

/** "2026-12-05" is accepted; "2026-02-30" and other formats are not. */
function isDateString(value) {
  if (!DATE_PATTERN.test(String(value || ""))) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Adds working days (Monday–Friday) to a "YYYY-MM-DD" date. */
function addWorkingDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`);
  let left = days;
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      left -= 1;
    }
  }
  return date.toISOString().slice(0, 10);
}

/**
 * Where a due date stands today: "soon" (one day left), "today", "overdue" or "ok".
 * Returns null when there is no due date or the work is done.
 */
function deadlineState(dueDate, today = collegeDate(), { done = false } = {}) {
  if (done || !isDateString(dueDate)) {
    return null;
  }
  if (today > dueDate) {
    return "overdue";
  }
  if (today === dueDate) {
    return "today";
  }
  return addDays(today, 1) === dueDate ? "soon" : "ok";
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Status of a request that waits for the director; its due date counts only then. */
const REQUEST_WAITING_STATUS = "Директор карап жатат";

/** Due date of a request sent to the director today. */
function requestDueDate(now = new Date()) {
  return addWorkingDays(collegeDate(now), REQUEST_REVIEW_WORKING_DAYS);
}

function requestDeadlineState(request, today = collegeDate()) {
  return deadlineState(request.dueDate, today, { done: request.status !== REQUEST_WAITING_STATUS });
}

function assignmentDeadlineState(assignment, today = collegeDate()) {
  return deadlineState(assignment.dueDate, today, { done: assignment.status === "completed" });
}

/** "2026-12-05" → "05.12.2026" for messages. */
function formatDueDate(dueDate) {
  return isDateString(dueDate) ? dueDate.split("-").reverse().join(".") : "";
}

module.exports = {
  REQUEST_REVIEW_WORKING_DAYS,
  REQUEST_WAITING_STATUS,
  addWorkingDays,
  assignmentDeadlineState,
  collegeDate,
  collegeHour,
  deadlineState,
  formatDueDate,
  isDateString,
  requestDeadlineState,
  requestDueDate,
};
