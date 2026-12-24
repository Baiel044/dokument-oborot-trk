// New Year decorations show by themselves from 20 December to 10 January (Kyrgyzstan time).
const FIRST_DAY = "12-20";
const LAST_DAY = "01-10";

/** The year being greeted during the holidays, or null for the rest of the year. */
export function getNewYear(now = new Date()) {
  const [year, month, day] = now.toLocaleDateString("en-CA", { timeZone: "Asia/Bishkek" }).split("-");
  const monthDay = `${month}-${day}`;
  if (monthDay >= FIRST_DAY) {
    return Number(year) + 1;
  }
  return monthDay <= LAST_DAY ? Number(year) : null;
}
