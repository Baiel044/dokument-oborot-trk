import { DeadlineBadge } from "../../components/ui/DeadlineBadge";
import { useLanguage } from "../../context/LanguageContext";
import { translateRequestType } from "../../utils/localization";
import { STATUS_RETURNED, formatShortDate, initials, readableStatus, readableText, statusToneClass } from "./requestUtils";

/** Short rows of the requests; the chosen one is shown next to the list. */
export function RequestList({ items, selectedId, showAuthor, labels, onSelect }) {
  const { language } = useLanguage();

  return (
    <ul className="request-list" aria-label={labels.listTitle}>
      {items.map((item) => {
        const type = translateRequestType(item.type, language);
        const author = readableText(item.authorName, labels.employee);
        const returnReason = item.status === STATUS_RETURNED ? readableText(item.directorComment, "") : "";
        return (
          <li key={item.id}>
            <button
              type="button"
              className={`request-list__item ${item.deadlineState === "overdue" ? "is-overdue" : ""}`}
              aria-current={item.id === selectedId ? "true" : undefined}
              onClick={() => onSelect(item)}
            >
              {showAuthor ? (
                <span className="request-avatar" aria-hidden="true">
                  {initials(author)}
                </span>
              ) : null}
              <span className="request-list__main">
                <span className="request-list__meta">
                  <span>{showAuthor ? author : type}</span>
                  <time dateTime={item.createdAt}>{formatShortDate(item.createdAt || item.startDate)}</time>
                </span>
                <strong>{readableText(item.documentTitle || type, labels.defaultTitle)}</strong>
                {returnReason ? <span className="request-list__reason">{returnReason}</span> : null}
                <span className="request-list__bottom">
                  {showAuthor ? <span>{type}</span> : null}
                  {showAuthor && item.deadlineState ? (
                    <DeadlineBadge dueDate={item.dueDate} state={item.deadlineState} />
                  ) : (
                    <span className={`tag ${statusToneClass(item.status)}`}>{readableStatus(item.status, language)}</span>
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
