import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, ExternalLink, FileText, Search } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { DeadlineBadge } from "../../components/ui/DeadlineBadge";
import { FolderIllustration } from "../documents/DocumentFolders";
import { ARCHIVE_VIEWER_ROLES, DocumentsTabs } from "../documents/DocumentsTabs";
import { translateRequestStatus, translateRequestType, translateRole } from "../../utils/localization";

const COPY = {
  ky: {
    title: "Документтер",
    subtitle: "Жөнөткөн жана кабыл алган документтер окуу жылдары боюнча папкаларда сакталат.",
    peopleSubtitle: "Кызматкердин папкасын ачыңыз.",
    root: "Папкалар",
    peopleRoot: "Кызматкерлер",
    search: "Кызматкерди издөө...",
    sent: "Жөнөткөн",
    sentHint: "Арыздар жана жүктөлгөн документтер",
    received: "Кабыл алган",
    receivedHint: "Тапшырмалар жана расмий PDF'тер",
    items: "документ",
    empty: "Бул папка бош",
    emptyText: "Документтер пайда болгондо ушул жерде сакталат.",
    noPeople: "Кызматкерлер табылган жок",
    date: "Күнү",
    from: "Жөнөткөн",
    open: "Ачуу",
    kinds: { request: "Арыз", document: "Документ", assignment: "Тапшырма", official: "Расмий PDF" },
    assignmentTypes: { execution: "Аткаруу үчүн", review: "Таанышуу үчүн" },
    assignmentStatuses: { sent: "Жөнөтүлдү", read: "Окулду", completed: "Аткарылды" },
  },
  ru: {
    title: "Документы",
    subtitle: "Отправленные и полученные документы хранятся в папках по учебным годам.",
    peopleSubtitle: "Откройте папку сотрудника.",
    root: "Папки",
    peopleRoot: "Сотрудники",
    search: "Поиск сотрудника...",
    sent: "Отправленные",
    sentHint: "Заявления и загруженные документы",
    received: "Полученные",
    receivedHint: "Поручения и официальные PDF",
    items: "док.",
    empty: "Папка пуста",
    emptyText: "Документы будут сохраняться здесь, когда появятся.",
    noPeople: "Сотрудники не найдены",
    date: "Дата",
    from: "Отправил",
    open: "Открыть",
    kinds: { request: "Заявление", document: "Документ", assignment: "Поручение", official: "Официальный PDF" },
    assignmentTypes: { execution: "К исполнению", review: "Для ознакомления" },
    assignmentStatuses: { sent: "Отправлено", read: "Прочитано", completed: "Исполнено" },
  },
};

function formatDate(value) {
  return new Date(value).toLocaleDateString("ru-RU", { timeZone: "Asia/Bishkek" });
}

function Folder({ name, hint, count, countLabel, onOpen }) {
  return (
    <li>
      <button className="document-folder" type="button" onClick={onOpen}>
        <FolderIllustration hasDocuments={count > 0} />
        <span className="document-folder__name">{name}</span>
        {hint ? <span className="archive-folder__hint">{hint}</span> : null}
        <span className="document-folder__count">
          {count} {countLabel}
        </span>
      </button>
    </li>
  );
}

/**
 * Second view of the "Documents" section, each employee's digital archive: Sent / Received folders, each split by academic year.
 * The leadership (director, admin, HR) starts from a folder per employee.
 */
export function ArchivePage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const toast = useToast();
  const copy = COPY[language] || COPY.ky;
  const [params, setParams] = useSearchParams();
  const isViewer = ARCHIVE_VIEWER_ROLES.includes(user.roleCode);
  const userId = params.get("user") || (isViewer ? "" : user.id);
  const box = params.get("box") || "";
  const year = params.get("year") || "";

  const [people, setPeople] = useState(null);
  const [archive, setArchive] = useState(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (isViewer && !userId) {
      setPeople(null);
      api
        .get("/api/archive/people")
        .then((data) => setPeople(data.people))
        .catch((error) => toast.error(error.message));
    }
  }, [isViewer, userId]);

  useEffect(() => {
    if (!userId) {
      return;
    }
    setArchive(null);
    const suffix = userId === user.id ? "" : `?userId=${encodeURIComponent(userId)}`;
    api
      .get(`/api/archive${suffix}`)
      .then(setArchive)
      .catch((error) => toast.error(error.message));
  }, [userId, user.id]);

  function go(next) {
    const search = new URLSearchParams({ view: "archive" });
    Object.entries(next).forEach(([key, value]) => value && search.set(key, value));
    setParams(search);
  }

  const items = archive && box ? archive[box] || [] : [];
  const years = useMemo(() => {
    const counts = new Map();
    items.forEach((item) => counts.set(item.academicYear, (counts.get(item.academicYear) || 0) + 1));
    return [...counts].sort((a, b) => b[0].localeCompare(a[0]));
  }, [items]);
  const yearItems = items.filter((item) => item.academicYear === year);

  const userParam = isViewer ? userId : "";
  const crumbs = [
    { label: isViewer ? copy.peopleRoot : copy.root, onClick: () => go({}) },
    ...(isViewer && archive && userId ? [{ label: archive.user.fullName, onClick: () => go({ user: userParam }) }] : []),
    ...(box ? [{ label: copy[box], onClick: () => go({ user: userParam, box }) }] : []),
    ...(year ? [{ label: year }] : []),
  ];

  function itemType(item) {
    if (item.kind === "assignment") return copy.assignmentTypes[item.type] || "";
    if (item.kind === "document") return "";
    return translateRequestType(item.type, language);
  }

  function itemStatus(item) {
    if (item.kind === "assignment") return copy.assignmentStatuses[item.status] || item.status;
    if (item.kind === "document") return "";
    return translateRequestStatus(item.status, language);
  }

  async function openFile(filePath) {
    try {
      await api.openFile(filePath);
    } catch (error) {
      toast.error(error.message);
    }
  }

  let content;
  if (isViewer && !userId) {
    const filtered = (people || []).filter((person) =>
      person.fullName.toLowerCase().includes(query.trim().toLowerCase())
    );
    content = !people ? (
      <PageSkeleton variant="list" rows={4} />
    ) : (
      <>
        <label className="archive-search">
          <Search size={16} aria-hidden="true" />
          <input value={query} placeholder={copy.search} onChange={(event) => setQuery(event.target.value)} />
        </label>
        {filtered.length ? (
          <ul className="document-folders__grid">
            {filtered.map((person) => (
              <Folder
                key={person.id}
                name={person.fullName}
                hint={translateRole(person.roleCode, language) || person.roleTitle}
                count={person.sent + person.received}
                countLabel={copy.items}
                onOpen={() => go({ user: person.id })}
              />
            ))}
          </ul>
        ) : (
          <EmptyState title={copy.noPeople} />
        )}
      </>
    );
  } else if (!archive) {
    content = <PageSkeleton variant="list" rows={4} />;
  } else if (!box) {
    content = (
      <ul className="document-folders__grid">
        {["sent", "received"].map((name) => (
          <Folder
            key={name}
            name={copy[name]}
            hint={copy[`${name}Hint`]}
            count={archive[name].length}
            countLabel={copy.items}
            onOpen={() => go({ user: userParam, box: name })}
          />
        ))}
      </ul>
    );
  } else if (!year) {
    content = years.length ? (
      <ul className="document-folders__grid">
        {years.map(([name, count]) => (
          <Folder key={name} name={name} count={count} countLabel={copy.items} onOpen={() => go({ user: userParam, box, year: name })} />
        ))}
      </ul>
    ) : (
      <EmptyState title={copy.empty} text={copy.emptyText} />
    );
  } else {
    content = yearItems.length ? (
      <ul className="archive-list">
        {yearItems.map((item) => (
          <li className="archive-item" key={`${item.kind}-${item.id}`}>
            <div className="archive-item__main">
              <span className="archive-item__tags">
                <span className="tag tag--blue">{copy.kinds[item.kind]}</span>
                {item.number ? <span className="tag">{item.number}</span> : null}
                {itemStatus(item) ? <span className="tag tag--gray">{itemStatus(item)}</span> : null}
                {item.kind === "assignment" ? <DeadlineBadge dueDate={item.dueDate} state={item.deadlineState} /> : null}
              </span>
              <strong>{item.title}</strong>
              <span className="muted-text">
                {copy.date}: {formatDate(item.date)}
                {itemType(item) ? ` · ${itemType(item)}` : ""}
                {item.from ? ` · ${copy.from}: ${item.from}` : ""}
              </span>
            </div>
            <div className="archive-item__actions">
              {item.files.map((entry) => (
                <button className="ghost-button" type="button" key={entry.filePath} onClick={() => openFile(entry.filePath)}>
                  <FileText size={16} aria-hidden="true" />
                  {entry.label}
                </button>
              ))}
              <Link className="ghost-button" to={item.link}>
                <ExternalLink size={16} aria-hidden="true" />
                {copy.open}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    ) : (
      <EmptyState title={copy.empty} text={copy.emptyText} />
    );
  }

  return (
    <div className="page">
      <section className="page-header">
        <div>
          <h1 className="page-title">{copy.title}</h1>
          <p className="page-subtitle">{isViewer && !userId ? copy.peopleSubtitle : copy.subtitle}</p>
        </div>
      </section>
      <DocumentsTabs active="archive" />
      <section className="panel archive-panel">
        <nav className="archive-breadcrumbs" aria-label={copy.root}>
          {crumbs.map((crumb, index) => (
            <span key={`${crumb.label}-${index}`} className="archive-breadcrumbs__item">
              {index > 0 ? <ChevronRight size={14} aria-hidden="true" /> : null}
              {crumb.onClick && index < crumbs.length - 1 ? (
                <button type="button" onClick={crumb.onClick}>
                  {crumb.label}
                </button>
              ) : (
                <span aria-current="page">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
        {content}
      </section>
    </div>
  );
}
