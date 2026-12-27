import { useEffect, useState } from "react";
import { Download, SlidersHorizontal } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { getLocale, translateAuditAction } from "../../utils/localization";

const EMPTY_FILTERS = { q: "", entityType: "", userId: "", dateFrom: "", dateTo: "", limit: "100" };

function buildQuery(filters) {
  return new URLSearchParams(
    Object.entries(filters)
      .map(([key, value]) => [key, value.trim()])
      .filter(([, value]) => value)
  ).toString();
}

function dayTitle(date, labels) {
  const day = date.toLocaleDateString(getLocale());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === new Date().toLocaleDateString(getLocale())) return `${labels.today}, ${day}`;
  if (day === yesterday.toLocaleDateString(getLocale())) return `${labels.yesterday}, ${day}`;
  return day;
}

/** The audit log by days; a row opens to show the address and the browser. */
export function AuditTab({ users, labels }) {
  const { language, t } = useLanguage();
  const toast = useToast();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [logs, setLogs] = useState(null);
  const [entityTypes, setEntityTypes] = useState([]);

  const { q: _query, limit, ...panelFilters } = filters;
  const activeCount =
    Object.values(panelFilters).filter(Boolean).length + (limit === EMPTY_FILTERS.limit ? 0 : 1);

  useEffect(() => {
    let isCurrent = true;
    // A short pause, so that typing does not send a request for every letter.
    const timer = window.setTimeout(async () => {
      try {
        const data = await api.get(`/api/audit-logs?${buildQuery(filters)}`);
        if (isCurrent) {
          setLogs(data.auditLogs);
          setEntityTypes(data.entityTypes || []);
        }
      } catch (error) {
        if (isCurrent) {
          setLogs((current) => current || []);
          toast.error(error.message);
        }
      }
    }, logs ? 300 : 0);
    return () => {
      isCurrent = false;
      window.clearTimeout(timer);
    };
  }, [filters]);

  function update(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  async function downloadCsv() {
    try {
      const url = URL.createObjectURL(await api.download(`/api/audit-logs/export.csv?${buildQuery(filters)}`));
      const link = document.createElement("a");
      link.href = url;
      link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (_error) {
      toast.error(labels.exportAuditError);
    }
  }

  const entityTitle = (type) => labels.entities[type] || type;
  const days = [];
  (logs || []).forEach((item) => {
    const date = new Date(item.createdAt);
    const title = dayTitle(date, labels);
    if (days.at(-1)?.title !== title) {
      days.push({ title, items: [] });
    }
    days.at(-1).items.push({ ...item, time: date.toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit" }) });
  });

  return (
    <>
      <div className="requests-toolbar">
        <div className="requests-toolbar__search">
          <input
            className="input"
            type="search"
            value={filters.q}
            placeholder={labels.searchAudit}
            aria-label={labels.searchAudit}
            onChange={(event) => update("q", event.target.value)}
          />
          <button
            className="ghost-button"
            type="button"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((current) => !current)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            {labels.filters}
            {activeCount ? <span className="requests-toolbar__count">{activeCount}</span> : null}
          </button>
          <button className="ghost-button" type="button" onClick={downloadCsv}>
            <Download size={16} aria-hidden="true" />
            {labels.csv}
          </button>
        </div>

        {showFilters ? (
          <div className="request-filters">
            <label>
              {labels.entity}
              <select value={filters.entityType} onChange={(event) => update("entityType", event.target.value)}>
                <option value="">{labels.allEvents}</option>
                {entityTypes.map((type) => (
                  <option key={type} value={type}>
                    {entityTitle(type)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {labels.actor}
              <select value={filters.userId} onChange={(event) => update("userId", event.target.value)}>
                <option value="">{labels.allUsers}</option>
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {labels.dateFrom}
              <input type="date" value={filters.dateFrom} onChange={(event) => update("dateFrom", event.target.value)} />
            </label>
            <label>
              {labels.dateTo}
              <input type="date" value={filters.dateTo} onChange={(event) => update("dateTo", event.target.value)} />
            </label>
            <label>
              {labels.limit}
              <select value={filters.limit} onChange={(event) => update("limit", event.target.value)}>
                {["50", "100", "200", "500"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <div className="request-filters__actions">
              <button className="ghost-button" type="button" onClick={() => setFilters(EMPTY_FILTERS)}>
                {labels.resetFilters}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {!logs ? (
        <section className="panel">
          <PageSkeleton variant="list" rows={5} label={t("common.loading")} />
        </section>
      ) : null}
      {logs && !logs.length ? (
        <section className="panel">
          <EmptyState title={labels.noEvents} text={labels.noEventsText} />
        </section>
      ) : null}
      {days.map((day) => (
        <section className="audit-day" key={day.title}>
          <h3>{day.title}</h3>
          <div className="panel requests-split__list">
            {day.items.map((item) => (
              <details className="audit-row" key={item.id}>
                <summary>
                  <time dateTime={item.createdAt}>{item.time}</time>
                  <strong>{translateAuditAction(item.action, language)}</strong>
                  <span>{item.userName || item.userId}</span>
                  <span className="tag">{entityTitle(item.entityType)}</span>
                </summary>
                <dl>
                  <dt>ID</dt>
                  <dd>{item.entityId || "—"}</dd>
                  <dt>{labels.ipAddress}</dt>
                  <dd>{item.ipAddress || "—"}</dd>
                  <dt>{labels.userAgent}</dt>
                  <dd>{item.userAgent || "—"}</dd>
                </dl>
              </details>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
