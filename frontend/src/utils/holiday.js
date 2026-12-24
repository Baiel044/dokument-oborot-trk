// New Year decorations show by themselves from 20 December to 10 January (Kyrgyzstan time).
const FIRST_DAY = "12-20";
const LAST_DAY = "01-10";

/** Whether the holiday look of the sign-in pages is on. */
export function isNewYearSeason(now = new Date()) {
  const [, month, day] = now.toLocaleDateString("en-CA", { timeZone: "Asia/Bishkek" }).split("-");
  const monthDay = `${month}-${day}`;
  return monthDay >= FIRST_DAY || monthDay <= LAST_DAY;
}
