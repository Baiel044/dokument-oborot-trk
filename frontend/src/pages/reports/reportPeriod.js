export const PERIOD_PRESETS = ["all", "month", "quarter", "year", "custom"];
// The academic year starts in September.
const ACADEMIC_YEAR_MONTH = 9;

const pad = (value) => String(value).padStart(2, "0");

/** Today in college time as "YYYY-MM-DD". */
export function collegeToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bishkek" });
}

/** The first and the last day of a ready-made period; "all" has no limits. */
export function presetRange(preset, today = collegeToday()) {
  const [year, month] = today.split("-").map(Number);
  if (preset === "month") {
    return { from: `${year}-${pad(month)}-01`, to: today };
  }
  if (preset === "quarter") {
    const start = new Date(Date.UTC(year, month - 3, 1));
    return { from: start.toISOString().slice(0, 10), to: today };
  }
  if (preset === "year") {
    return { from: `${month >= ACADEMIC_YEAR_MONTH ? year : year - 1}-${pad(ACADEMIC_YEAR_MONTH)}-01`, to: today };
  }
  return { from: "", to: "" };
}
