const { REQUEST_REVIEW_WORKING_DAYS, addWorkingDays, collegeDate, requestDeadlineState } = require("./deadlines");
const { normalizeRequestStatus } = require("./catalogs");
const { STATUS_DIRECTOR_REVIEW, STATUS_DRAFT } = require("./requestWorkflow");

const MAX_MONTHS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The college date of a stored moment, or "" when the moment is missing or broken. */
function dateOf(value) {
  const date = new Date(value || "");
  return Number.isNaN(date.getTime()) ? "" : collegeDate(date);
}

/** Whether a stored moment falls into the period; both ends are included and either may be empty. */
function isInPeriod(value, { from, to }) {
  if (!from && !to) {
    return true;
  }
  const date = dateOf(value);
  return Boolean(date) && (!from || date >= from) && (!to || date <= to);
}

function nextMonth(month) {
  const [year, number] = month.split("-").map(Number);
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, "0")}`;
}

/** Requests per month without gaps, the last twelve months at most: [{ month: "2026-12", total }]. */
function countByMonth(requests) {
  const totals = {};
  requests.forEach((request) => {
    const month = dateOf(request.createdAt).slice(0, 7);
    if (month) {
      totals[month] = (totals[month] || 0) + 1;
    }
  });

  const known = Object.keys(totals).sort();
  if (!known.length) {
    return [];
  }

  const months = [];
  for (let month = known[0]; month <= known.at(-1); month = nextMonth(month)) {
    months.push({ month, total: totals[month] || 0 });
  }
  return months.slice(-MAX_MONTHS);
}

/**
 * How fast the director decides. A request returned and sent again counts once for every time it was sent,
 * because each time starts a new deadline.
 */
function buildReviewStats(requests) {
  let decided = 0;
  let onTime = 0;
  let totalMs = 0;
  let overdueNow = 0;

  requests.forEach((request) => {
    if (requestDeadlineState({ ...request, status: normalizeRequestStatus(request.status) }) === "overdue") {
      overdueNow += 1;
    }

    let sentAt = "";
    (request.routeHistory || []).forEach((step) => {
      const status = normalizeRequestStatus(step.status);
      if (!dateOf(step.createdAt)) {
        return;
      }
      if (status === STATUS_DIRECTOR_REVIEW) {
        sentAt = step.createdAt;
      } else if (sentAt && status && status !== STATUS_DRAFT) {
        decided += 1;
        totalMs += new Date(step.createdAt) - new Date(sentAt);
        if (dateOf(step.createdAt) <= addWorkingDays(dateOf(sentAt), REQUEST_REVIEW_WORKING_DAYS)) {
          onTime += 1;
        }
        sentAt = "";
      }
    });
  });

  return {
    decided,
    onTime,
    onTimePercent: decided ? Math.round((onTime / decided) * 100) : null,
    averageDays: decided ? Math.round((totalMs / decided / DAY_MS) * 10) / 10 : null,
    overdueNow,
    limitWorkingDays: REQUEST_REVIEW_WORKING_DAYS,
  };
}

module.exports = { buildReviewStats, countByMonth, isInPeriod };
