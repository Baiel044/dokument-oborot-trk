import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCircle2, CheckCheck, Clock, FileText, MessageSquare, ShieldCheck, Undo2 } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { dayGroup, formatDayLabel, formatTime } from "../../utils/dates";

const ALLOWED_NOTIFICATION_PATHS = new Set([
  "/",
  "/messages",
  "/requests",
  "/documents",
  "/notifications",
  "/profile",
  "/users",
  "/reports",
  "/admin",
]);

const PAGE_SIZE = 30;
const DAY_GROUPS = ["today", "yesterday", "earlier"];

const LABELS = {
  ky: {
    title: "Билдирүүлөр",
    markAll: "Баарын окулду кылуу",
    all: "Баары",
    unread: "Окулбаган",
    noUnread: "Окулбаган билдирүү жок",
    noUnreadText: "Баарын окуп чыктыңыз.",
    isUnread: "Окула элек",
    unreadable: "Билдирүүнүн тексти окулбайт",
    showMore: "Дагы көрсөтүү",
    days: { today: "Бүгүн", yesterday: "Кечээ", earlier: "Мурунку" },
  },
  ru: {
    title: "Уведомления",
    markAll: "Прочитать все",
    all: "Все",
    unread: "Непрочитанные",
    noUnread: "Непрочитанных уведомлений нет",
    noUnreadText: "Вы всё прочитали.",
    isUnread: "Не прочитано",
    unreadable: "Текст уведомления не читается",
    showMore: "Показать ещё",
    days: { today: "Сегодня", yesterday: "Вчера", earlier: "Ранее" },
  },
};

/** One icon and colour for each kind of notification, so that the kind is seen before the text is read. */
const KINDS = {
  message: { Icon: MessageSquare, tone: "blue" },
  deadline: { Icon: Clock, tone: "orange" },
  returned: { Icon: Undo2, tone: "red" },
  done: { Icon: CheckCircle2, tone: "green" },
  admin: { Icon: ShieldCheck, tone: "purple" },
  document: { Icon: FileText, tone: "blue" },
  other: { Icon: Bell, tone: "muted" },
};

function getKind(title, targetPath) {
  const text = String(title || "").toLowerCase();
  if (targetPath.startsWith("/messages")) return "message";
  if (/мөөнөт|срок/.test(text)) return "deadline";
  if (/кайтарыл|четке кагыл|возвращ|отклон/.test(text)) return "returned";
  if (/бекитил|тастыктал|аткарыл|даяр|одобр|исполн/.test(text)) return "done";
  if (targetPath.startsWith("/admin") || targetPath.startsWith("/users")) return "admin";
  return /^\/(requests|documents)/.test(targetPath) ? "document" : "other";
}

function getSafeNotificationTarget(targetPath) {
  const rawTarget = String(targetPath || "");
  if (!rawTarget.startsWith("/") || rawTarget.startsWith("//")) {
    return "";
  }

  try {
    const url = new URL(rawTarget, window.location.origin);
    if (url.origin !== window.location.origin || !ALLOWED_NOTIFICATION_PATHS.has(url.pathname)) {
      return "";
    }

    return `${url.pathname}${url.search}`;
  } catch (_error) {
    return "";
  }
}

function isUnreadableText(value) {
  const text = String(value || "").trim();
  const questionMarks = text.match(/\?/g) || [];
  const mojibakePairs = text.match(/[РС][\u0400-\u04ff]/g) || [];
  const readablePart = text.replace(/[?\s.,:;!"'()\-вЂ“вЂ”>В«В»/\\]+/g, "");
  return (questionMarks.length >= 3 && !readablePart) || mojibakePairs.length >= 3;
}

function readableText(value, fallback) {
  const text = String(value || "").trim();
  return text && !isUnreadableText(text) ? text : fallback;
}

export function NotificationsPage() {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const toast = useToast();
  const labels = LABELS[language] || LABELS.ky;
  const [notifications, setNotifications] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    loadNotifications().catch((error) => toast.error(error.message));

    // A failed refresh keeps the list on the screen.
    const refresh = () => loadNotifications().catch(() => null);
    window.addEventListener("app:badges-refresh", refresh);
    return () => window.removeEventListener("app:badges-refresh", refresh);
  }, []);

  async function loadNotifications() {
    try {
      setNotifications((await api.get("/api/notifications")).notifications);
    } finally {
      setLoaded(true);
    }
  }

  async function openNotification(notification) {
    const targetPath = getSafeNotificationTarget(notification.targetPath);
    if (!notification.isRead) {
      try {
        await api.put(`/api/notifications/${notification.id}/read`, {});
        window.dispatchEvent(new Event("app:badges-refresh"));
      } catch (error) {
        toast.error(error.message);
      }
    }
    if (targetPath) {
      navigate(targetPath);
    }
  }

  async function markAllAsRead() {
    try {
      await api.put("/api/notifications/read-all", {});
      window.dispatchEvent(new Event("app:badges-refresh"));
    } catch (error) {
      toast.error(error.message);
    }
  }

  const unread = notifications.filter((item) => !item.isRead);
  const chosen = unreadOnly ? unread : notifications;
  const visible = chosen.slice(0, limit);

  function chooseFilter(value) {
    setUnreadOnly(value);
    setLimit(PAGE_SIZE);
  }

  return (
    <div className="notifications-model">
      <section className="notifications-model__panel">
        <div className="notifications-model__header">
          <h1>{labels.title}</h1>
          {unread.length ? (
            <button className="ghost-button" type="button" onClick={markAllAsRead}>
              <CheckCheck size={18} aria-hidden="true" />
              {labels.markAll}
            </button>
          ) : null}
        </div>

        {notifications.length ? (
          <div className="request-groups">
            <button type="button" aria-pressed={!unreadOnly} onClick={() => chooseFilter(false)}>
              {labels.all} <span>{notifications.length}</span>
            </button>
            <button type="button" aria-pressed={unreadOnly} onClick={() => chooseFilter(true)}>
              {labels.unread} <span>{unread.length}</span>
            </button>
          </div>
        ) : null}

        {!loaded ? (
          <PageSkeleton variant="list" rows={5} label={t("common.loading")} />
        ) : visible.length ? (
          DAY_GROUPS.map((group) => {
            const items = visible.filter((item) => dayGroup(item.createdAt) === group);
            return items.length ? (
              <section className="notifications-model__day" key={group}>
                <h2>{labels.days[group]}</h2>
                <div className="notifications-model__list">
                  {items.map((item) => {
                    const { Icon, tone } = KINDS[getKind(item.title || item.text, getSafeNotificationTarget(item.targetPath))];
                    const title = readableText(item.title || item.text, labels.unreadable);
                    const text = item.text && item.text !== item.title ? readableText(item.text, "") : "";
                    return (
                      <button
                        className={item.isRead ? "notification-card notification-card--read" : "notification-card"}
                        type="button"
                        key={item.id}
                        onClick={() => openNotification(item)}
                      >
                        <span className={`notification-card__icon notification-card__icon--${tone}`}>
                          <Icon size={20} aria-hidden="true" />
                        </span>
                        <span className="notification-card__body">
                          <strong>{title}</strong>
                          {text ? <small>{text}</small> : null}
                        </span>
                        <time dateTime={item.createdAt}>
                          {group === "earlier" ? `${formatDayLabel(item.createdAt, language)}, ` : ""}
                          {formatTime(item.createdAt)}
                        </time>
                        {!item.isRead ? (
                          <span className="notification-card__dot" role="img" aria-label={labels.isUnread} />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null;
          })
        ) : unreadOnly && notifications.length ? (
          <EmptyState title={labels.noUnread} text={labels.noUnreadText} />
        ) : (
          <EmptyState title={t("notifications.noNotifications")} text={t("notifications.noNotificationsText")} />
        )}

        {chosen.length > limit ? (
          <button className="ghost-button notifications-model__more" type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>
            {labels.showMore} ({chosen.length - limit})
          </button>
        ) : null}
      </section>
    </div>
  );
}
