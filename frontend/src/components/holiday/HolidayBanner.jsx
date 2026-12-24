import { useState } from "react";
import { X } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { getNewYear } from "../../utils/holiday";
import { ChristmasTree } from "./ChristmasTree";
import { Snow } from "./Snow";

const HIDDEN_KEY = "eduflow-holiday-hidden";
const COPY = {
  ky: {
    title: (year) => `Жаңы ${year}-жылыңыздар менен!`,
    text: "Ден соолук, ийгилик жана бакубат жашоо каалайбыз.",
    close: "Жабуу",
  },
  ru: {
    title: (year) => `С Новым ${year} годом!`,
    text: "Желаем здоровья, успехов и благополучия.",
    close: "Закрыть",
  },
};

function readHiddenYear() {
  try {
    return Number(localStorage.getItem(HIDDEN_KEY));
  } catch {
    return 0;
  }
}

/** New Year greeting with light snow behind the page; closing it hides both until the next New Year. */
export function HolidayBanner() {
  const { language } = useLanguage();
  const copy = COPY[language] || COPY.ky;
  const year = getNewYear();
  const [hidden, setHidden] = useState(() => readHiddenYear() === year);

  if (!year || hidden) {
    return null;
  }

  function hide() {
    try {
      localStorage.setItem(HIDDEN_KEY, String(year));
    } catch {
      // Without storage the banner returns on the next visit.
    }
    setHidden(true);
  }

  return (
    <>
      <Snow count={26} className="holiday-snow--page" />
      <section className="holiday-banner">
        <div>
          <strong>{copy.title(year)}</strong>
          <p>{copy.text}</p>
        </div>
        <div className="holiday-banner__trees" aria-hidden="true">
          <ChristmasTree />
          <ChristmasTree />
          <ChristmasTree />
        </div>
        <button type="button" onClick={hide} aria-label={copy.close} title={copy.close}>
          <X size={18} aria-hidden="true" />
        </button>
      </section>
    </>
  );
}
