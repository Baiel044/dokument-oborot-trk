import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

const COPY = {
  ky: { label: "Барактар", previous: "Мурунку барак", next: "Кийинки барак", of: (from, to, total) => `${total} ичинен ${from}–${to}` },
  ru: { label: "Страницы", previous: "Предыдущая страница", next: "Следующая страница", of: (from, to, total) => `${from}–${to} из ${total}` },
};

/** Previous/next buttons under a long list; nothing while everything fits on one page. */
export function Pagination({ page, pageSize, total, onChange }) {
  const { language } = useLanguage();
  const copy = COPY[language] || COPY.ky;
  const pageCount = Math.ceil(total / pageSize);
  if (pageCount <= 1) {
    return null;
  }

  return (
    <nav className="pagination" aria-label={copy.label}>
      <span>{copy.of((page - 1) * pageSize + 1, Math.min(page * pageSize, total), total)}</span>
      <button
        className="ghost-button"
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label={copy.previous}
        title={copy.previous}
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <strong>
        {page} / {pageCount}
      </strong>
      <button
        className="ghost-button"
        type="button"
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
        aria-label={copy.next}
        title={copy.next}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </nav>
  );
}
