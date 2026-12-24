import { useEffect, useState } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { api } from "../../services/api";

const COPY = {
  ky: {
    title: "Сервердин диски",
    text: "80%дан ашканда администраторго билдирме келет.",
    used: (used, total) => `${total} ичинен ${used} ээленген`,
    database: "Маалымат базасы",
    uploads: "Жүктөлгөн файлдар",
    backups: "Сервердеги backup'тар",
    free: "Бош орун",
  },
  ru: {
    title: "Диск сервера",
    text: "Когда занято больше 80%, администратор получит уведомление.",
    used: (used, total) => `Занято ${used} из ${total}`,
    database: "База данных",
    uploads: "Загруженные файлы",
    backups: "Резервные копии на сервере",
    free: "Свободно",
  },
};

function formatSize(bytes) {
  const megabytes = bytes / 1024 / 1024;
  return megabytes >= 1024 ? `${(megabytes / 1024).toFixed(1)} ГБ` : `${megabytes.toFixed(megabytes < 10 ? 1 : 0)} МБ`;
}

/** Shows an administrator how full the server's disk is. */
export function StoragePanel() {
  const { language } = useLanguage();
  const copy = COPY[language] || COPY.ky;
  const [usage, setUsage] = useState(null);

  useEffect(() => {
    api.get("/api/admin/backup/storage").then(setUsage).catch(() => setUsage(null));
  }, []);

  if (!usage) {
    return null;
  }

  const tone = usage.usedPercent >= 90 ? "danger" : usage.usedPercent >= 80 ? "warning" : "normal";
  const rows = [
    [copy.uploads, usage.uploadsBytes],
    [copy.backups, usage.backupsBytes],
    [copy.database, usage.databaseBytes],
    [copy.free, usage.freeBytes],
  ];

  return (
    <section className={`panel storage-panel storage-panel--${tone}`}>
      <div className="panel__header">
        <div>
          <h3>{copy.title}</h3>
          <p className="muted-text">{copy.text}</p>
        </div>
        <strong className="storage-panel__percent">{usage.usedPercent}%</strong>
      </div>
      <progress max="100" value={usage.usedPercent} aria-label={copy.title} />
      <p className="muted-text">{copy.used(formatSize(usage.usedBytes), formatSize(usage.totalBytes))}</p>
      <dl>
        {rows.map(([label, bytes]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{formatSize(bytes)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
