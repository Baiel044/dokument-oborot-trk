import { AlarmClock } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

/** "2026-12-05" → "05.12.2026". */
export function formatDueDate(dueDate) {
  return /^\d{4}-\d{2}-\d{2}$/.test(dueDate || "") ? dueDate.split("-").reverse().join(".") : "";
}

/**
 * Due date of a task or request: red when overdue, amber on the last day or the day before,
 * grey otherwise. Nothing is shown when there is no due date or the work is done (state null).
 */
export function DeadlineBadge({ dueDate, state }) {
  const { t } = useLanguage();
  if (!state || !dueDate) {
    return null;
  }
  const date = formatDueDate(dueDate);
  const label = {
    overdue: `${t("deadline.overdue")} · ${date}`,
    today: t("deadline.today"),
    soon: t("deadline.soon"),
    ok: `${t("deadline.due")}: ${date}`,
  }[state];
  return (
    <span className={`deadline-badge deadline-badge--${state}`} title={`${t("deadline.due")}: ${date}`}>
      <AlarmClock size={14} aria-hidden="true" />
      {label}
    </span>
  );
}
