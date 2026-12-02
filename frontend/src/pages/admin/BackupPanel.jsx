import { useEffect, useState } from "react";
import { AlertTriangle, DownloadCloud, Loader2 } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";

const DOWNLOAD_EVERY_DAYS = 30;

const copyByLanguage = {
  ky: {
    title: "Backup (запастык көчүрмө)",
    text: "Маалымат базасы жана бардык файлдар бир ZIP файл болуп жүктөлөт. Сервердеги backup'тар ошол эле дискте турат, ошондуктан көчүрмөнү айына бир жолу компьютерге же флешкага сактап туруңуз.",
    last: "Акыркы жүктөө",
    never: "Али бир да жолу жүктөлгөн эмес",
    overdue: "30 күндөн ашык убакыт өттү. Жаңы көчүрмөнү жүктөп алыңыз.",
    download: "Backup'ты жүктөп алуу",
    preparing: "Даярдалууда...",
    warning: "ZIP файлда кызматкерлердин жеке маалыматтары бар. Аны коопсуз жерде сактаңыз жана эч кимге бербеңиз.",
    done: "Backup жүктөлүп алынды.",
    error: "Backup'ты жүктөө мүмкүн болгон жок.",
  },
  ru: {
    title: "Резервная копия (backup)",
    text: "База данных и все файлы скачиваются одним ZIP-файлом. Резервные копии на сервере лежат на том же диске, поэтому раз в месяц сохраняйте копию на компьютер или флешку.",
    last: "Последнее скачивание",
    never: "Ещё ни разу не скачивалась",
    overdue: "Прошло больше 30 дней. Скачайте новую копию.",
    download: "Скачать резервную копию",
    preparing: "Подготовка...",
    warning: "В ZIP-файле есть персональные данные сотрудников. Храните его в надёжном месте и никому не передавайте.",
    done: "Резервная копия скачана.",
    error: "Не удалось скачать резервную копию.",
  },
};

function formatDateTime(value) {
  return new Date(value).toLocaleString("ru-RU", {
    timeZone: "Asia/Bishkek",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Lets an administrator keep a copy of the whole system off the server. */
export function BackupPanel() {
  const { language } = useLanguage();
  const toast = useToast();
  const copy = copyByLanguage[language] || copyByLanguage.ky;
  const [lastDownloadedAt, setLastDownloadedAt] = useState(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get("/api/admin/backup")
      .then((data) => setLastDownloadedAt(data.lastDownloadedAt))
      .catch(() => setLastDownloadedAt(null));
  }, []);

  async function download() {
    setBusy(true);
    try {
      const blob = await api.download("/api/admin/backup/download");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `eduflow-backup-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bishkek" })}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setLastDownloadedAt(new Date().toISOString());
      toast.success(copy.done);
    } catch (error) {
      toast.error(error.message || copy.error);
    } finally {
      setBusy(false);
    }
  }

  const overdue =
    lastDownloadedAt === null ||
    (lastDownloadedAt && Date.now() - Date.parse(lastDownloadedAt) > DOWNLOAD_EVERY_DAYS * 24 * 60 * 60 * 1000);

  return (
    <section className={`panel backup-panel${overdue ? " is-overdue" : ""}`}>
      <div className="panel__header">
        <div>
          <h3>{copy.title}</h3>
          <p className="muted-text">{copy.text}</p>
        </div>
      </div>
      <div className="backup-panel__body">
        <p className="backup-panel__status">
          {overdue ? <AlertTriangle size={16} aria-hidden="true" /> : null}
          <span>
            {copy.last}:{" "}
            <strong>{lastDownloadedAt ? formatDateTime(lastDownloadedAt) : lastDownloadedAt === null ? copy.never : "…"}</strong>
            {overdue && lastDownloadedAt ? ` · ${copy.overdue}` : null}
          </span>
        </p>
        <button className="btn btn-primary" type="button" onClick={download} disabled={busy}>
          {busy ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <DownloadCloud size={16} aria-hidden="true" />}
          {busy ? copy.preparing : copy.download}
        </button>
        <p className="backup-panel__warning">{copy.warning}</p>
      </div>
    </section>
  );
}
