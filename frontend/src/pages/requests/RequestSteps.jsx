import { Check } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { translateRole } from "../../utils/localization";
import { requestProgress } from "./requestUtils";

/** Where the request is on its way: sent → director → department → completed. */
export function RequestSteps({ item, labels }) {
  const { language } = useLanguage();
  const progress = requestProgress(item.status);
  if (!progress) {
    return null;
  }
  const department = progress.current === 2 ? translateRole(item.currentRecipientRole, language) : "";
  const steps = [progress.current === 0 ? labels.stepAuthor : labels.stepSent, labels.stepDirector, department || labels.stepDepartment, labels.stepDone];

  return (
    <ol className="request-steps" aria-label={labels.routeTitle}>
      {steps.map((label, index) => {
        const state = index < progress.done ? "done" : index === progress.current ? "current" : "next";
        return (
          <li key={index} className={`request-steps__item is-${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="request-steps__dot" aria-hidden="true">
              {state === "done" ? <Check size={13} strokeWidth={3} /> : null}
            </span>
            <span className="request-steps__label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
