import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";

/** Roles that open every employee's folders; everyone else sees only their own, by year. */
export const ARCHIVE_VIEWER_ROLES = ["ADMIN", "DIRECTOR", "HR"];

const COPY = {
  ky: { label: "Документтердин көрүнүшү", byType: "Түрү боюнча", byYear: "Жылдар боюнча", byPerson: "Кызматкерлер боюнча" },
  ru: { label: "Вид документов", byType: "По типам", byYear: "По годам", byPerson: "По сотрудникам" },
};

/** Two views of the "Documents" section: by category, or folders by employee and academic year. */
export function DocumentsTabs({ active }) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const copy = COPY[language] || COPY.ky;
  const tabs = [
    { view: "types", to: "/documents", label: copy.byType },
    {
      view: "archive",
      to: "/documents?view=archive",
      label: ARCHIVE_VIEWER_ROLES.includes(user.roleCode) ? copy.byPerson : copy.byYear,
    },
  ];

  return (
    <nav className="segmented-control documents-tabs" aria-label={copy.label}>
      {tabs.map((tab) => (
        <Link
          key={tab.view}
          to={tab.to}
          className={`segmented-control__item ${tab.view === active ? "segmented-control__item--active" : ""}`}
          aria-current={tab.view === active ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
