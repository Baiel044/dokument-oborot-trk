import { getLocale } from "./localization";

const DAY_LABELS = {
  ky: { today: "Бүгүн", yesterday: "Кечээ" },
  ru: { today: "Сегодня", yesterday: "Вчера" },
};

/** The start of the reader's local day, `daysAgo` days back. */
function startOfDay(daysAgo = 0) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - daysAgo);
  return date;
}

/** "today", "yesterday" or "earlier" for a stored moment. */
export function dayGroup(value) {
  const date = new Date(value || 0);
  if (date >= startOfDay()) return "today";
  return date >= startOfDay(1) ? "yesterday" : "earlier";
}

/** "Бүгүн", "Кечээ" or "24.12.2026". */
export function formatDayLabel(value, language) {
  const labels = DAY_LABELS[language] || DAY_LABELS.ky;
  return labels[dayGroup(value)] || new Date(value).toLocaleDateString(getLocale());
}

export function formatTime(value) {
  return new Date(value).toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit" });
}
