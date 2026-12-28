import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Download, FileText, Undo2 } from "lucide-react";
import { useToast } from "../../context/ToastContext";
import { useLanguage } from "../../context/LanguageContext";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { api } from "../../services/api";
import {
  getLocale,
  translateDocumentCategory,
  translateRequestStatus,
  translateRequestType,
  translateRole,
} from "../../utils/localization";
import { BarChart, MonthChart, ReviewCard } from "./ReportCharts";
import { REPORT_LABELS } from "./reportLabels";
import { PERIOD_PRESETS, collegeToday, presetRange } from "./reportPeriod";

function ReportMetric({ title, value, accent, Icon }) {
  return (
    <article className={`report-metric report-metric--${accent}`}>
      <span className="report-metric__icon">
        <Icon size={24} aria-hidden="true" />
      </span>
      <span>
        <strong>{value}</strong>
        <small>{title}</small>
      </span>
    </article>
  );
}

function translateEntries(metrics, translate, language) {
  return Object.entries(metrics || {}).map(([key, value]) => [translate(key, language) || key, value]);
}

export function ReportsPage() {
  const { language, t } = useLanguage();
  const toast = useToast();
  const labels = REPORT_LABELS[language] || REPORT_LABELS.ky;
  const [preset, setPreset] = useState("all");
  const [range, setRange] = useState(presetRange("all"));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const query = new URLSearchParams(Object.entries(range).filter(([, value]) => value)).toString();
  const search = query ? `?${query}` : "";

  useEffect(() => {
    // A slow answer for a period chosen earlier must not replace the current one.
    let current = true;
    setLoading(true);
    api
      .get(`/api/reports/summary${search}`)
      .then((data) => current && setReport(data))
      .catch((error) => current && toast.error(error.message))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [search]);

  function choosePreset(next) {
    setPreset(next);
    // "Another period" starts with the dates on the screen.
    if (next !== "custom") {
      setRange(presetRange(next));
    }
  }

  function changeDate(field, value) {
    const next = { ...range, [field]: value };
    if (next.from && next.to && next.from > next.to) {
      next[field === "from" ? "to" : "from"] = value;
    }
    setRange(next);
  }

  async function downloadReport(extension) {
    try {
      const blob = await api.download(`/api/reports/summary.${extension}${search}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `eduflow-report-${[range.from, range.to || collegeToday()].filter(Boolean).join("_")}.${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (_error) {
      toast.error(labels.exportError);
    }
  }

  const totals = report?.requestTotals;

  return (
    <div className="reports-model">
      <section className="reports-model__header">
        <div>
          <h1>{labels.title}</h1>
          {report ? (
            <p className="page-subtitle">
              {labels.generatedAt}:{" "}
              {new Date(report.generatedAt).toLocaleString(getLocale(), {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          ) : null}
        </div>
        <div className="reports-model__actions">
          {["csv", "pdf"].map((extension) => (
            <button className="ghost-button" type="button" key={extension} onClick={() => downloadReport(extension)}>
              <Download size={16} aria-hidden="true" />
              {extension.toUpperCase()}
            </button>
          ))}
        </div>
      </section>

      <section className="reports-model__period" aria-label={labels.period}>
        <div className="request-groups">
          {PERIOD_PRESETS.map((key) => (
            <button type="button" key={key} aria-pressed={preset === key} onClick={() => choosePreset(key)}>
              {labels.presets[key]}
            </button>
          ))}
        </div>
        {preset === "custom" ? (
          <div className="reports-model__dates">
            {["from", "to"].map((field) => (
              <label key={field}>
                {labels[field]}
                <input type="date" value={range[field]} onChange={(event) => changeDate(field, event.target.value)} />
              </label>
            ))}
          </div>
        ) : null}
      </section>

      {report ? (
        <div className={`reports-model__body ${loading ? "is-loading" : ""}`} aria-busy={loading}>
          <section className="reports-model__metrics">
            <ReportMetric title={labels.requests} value={totals.total} accent="blue" Icon={FileText} />
            <ReportMetric title={labels.approved} value={totals.approved} accent="green" Icon={CheckCircle2} />
            <ReportMetric title={labels.pending} value={totals.pending} accent="orange" Icon={Clock} />
            <ReportMetric title={labels.returned} value={totals.returned} accent="red" Icon={Undo2} />
          </section>
          <section className="reports-model__charts">
            <MonthChart title={labels.byMonth} hint={labels.byMonthHint} months={report.requestsByMonth} labels={labels} />
            <ReviewCard review={report.review} labels={labels} />
          </section>
          <section className="reports-model__charts reports-model__charts--two">
            <BarChart
              title={labels.byType}
              entries={translateEntries(report.requestsByType, translateRequestType, language)}
              labels={labels}
            />
            <BarChart
              title={labels.byStatus}
              entries={translateEntries(report.requestsByStatus, translateRequestStatus, language)}
              labels={labels}
            />
            <BarChart
              title={`${labels.byCategory}: ${report.totalDocuments}`}
              entries={translateEntries(report.documentsByCategory, translateDocumentCategory, language)}
              labels={labels}
            />
            {report.canViewUserStats ? (
              <BarChart
                title={labels.byRole}
                hint={labels.byRoleHint}
                entries={translateEntries(report.usersByRole, translateRole, language)}
                labels={labels}
              />
            ) : null}
          </section>
        </div>
      ) : loading ? (
        <PageSkeleton variant="dashboard" label={t("reports.loading")} />
      ) : (
        <p className="muted-text">{labels.noData}</p>
      )}
    </div>
  );
}
