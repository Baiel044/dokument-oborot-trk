import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCheck, MessageSquarePlus, X } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { sendRealtime, subscribeRealtime } from "../../services/realtime";
import { translateDepartment, translateRole } from "../../utils/localization";
import { ChatList } from "./ChatList";
import { ChatView } from "./ChatView";
import { GLOBAL_CHAT, buildConversations, chatDepartmentId, departmentChat } from "./conversations";
import { MESSAGE_LABELS } from "./messageLabels";

// A fallback only: the WebSocket reports new messages at once.
const MESSAGES_REFRESH_MS = 60_000;

/** Conversations on the left, the open one on the right; a phone shows one of them at a time. */
export function MessagesPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const toast = useToast();
  const labels = MESSAGE_LABELS[language] || MESSAGE_LABELS.ky;
  const [searchParams, setSearchParams] = useSearchParams();
  // Notifications link to ?partnerId=, the common chat and the departments use ?chat=.
  const openKey = searchParams.get("partnerId") || searchParams.get("chat") || "";
  const [messages, setMessages] = useState(null);
  const [users, setUsers] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [query, setQuery] = useState("");
  const [isPicking, setIsPicking] = useState(false);
  const [drafts, setDrafts] = useState({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [socketStatus, setSocketStatus] = useState("connecting");
  const lastGlobalText = useRef("");

  useEffect(
    () =>
      subscribeRealtime((event) => {
        if (event.type === "status") {
          setSocketStatus(event.status);
        } else if (event.payload.type === "chat:error") {
          // The common chat answers later than the field was cleared: the text comes back to it.
          setError(event.payload.message);
          setDrafts((current) =>
            current[GLOBAL_CHAT] ? current : { ...current, [GLOBAL_CHAT]: lastGlobalText.current }
          );
        }
      }),
    []
  );

  // New messages arrive through the "app:badges-refresh" event of the shell.
  useEffect(() => {
    loadMessages();
    api.get("/api/users/directory").then((data) => setUsers(data.users || [])).catch(() => null);
    api.get("/api/meta/catalogs").then((data) => setDepartments(data.departments || [])).catch(() => null);

    const timer = window.setInterval(loadMessages, MESSAGES_REFRESH_MS);
    window.addEventListener("focus", loadMessages);
    window.addEventListener("app:badges-refresh", loadMessages);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", loadMessages);
      window.removeEventListener("app:badges-refresh", loadMessages);
    };
  }, []);

  async function loadMessages() {
    try {
      setMessages((await api.get("/api/messages")).messages);
    } catch (loadError) {
      // A failed refresh keeps the messages on the screen, the next one follows soon.
      setMessages((current) => {
        if (!current) setError(loadError.message);
        return current || [];
      });
    }
  }

  const conversations = useMemo(() => buildConversations(messages || [], user.id), [messages, user.id]);

  function describeChat(key, conversation) {
    const base = { key, messages: [], unread: 0, ...conversation };
    if (key === GLOBAL_CHAT) {
      return { ...base, kind: "global", title: labels.global, hint: labels.globalHint, canWrite: true };
    }
    const departmentId = chatDepartmentId(key);
    if (departmentId) {
      return {
        ...base,
        kind: "department",
        title: translateDepartment(departmentId, language),
        hint: labels.departmentHint,
        canWrite: true,
      };
    }
    const person = users?.find((item) => item.id === key);
    return {
      ...base,
      kind: "person",
      title: person?.fullName || base.partnerName || labels.unknown,
      avatar: person?.avatar,
      hint: person
        ? [translateRole(person.roleTitle, language), translateDepartment(person.departmentTitle, language)]
            .filter(Boolean)
            .filter((part, index, parts) => parts.indexOf(part) === index)
            .join(" · ")
        : "",
      // Until the staff list arrives nobody is taken for a blocked employee.
      canWrite: !users || Boolean(person),
    };
  }

  const chats = conversations.map((conversation) => describeChat(conversation.key, conversation));
  if (!chats.some((chat) => chat.key === GLOBAL_CHAT)) {
    chats.push(describeChat(GLOBAL_CHAT));
  }
  const openChat = openKey ? chats.find((chat) => chat.key === openKey) || describeChat(openKey) : null;
  const totalUnread = chats.reduce((total, chat) => total + chat.unread, 0);

  // An open conversation is read, also when a new message comes into it.
  const openUnread = openChat?.kind === "person" ? openChat.unread : 0;
  useEffect(() => {
    if (!openUnread) return undefined;

    function readOpenChat() {
      if (document.visibilityState !== "visible") return;
      api
        .put(`/api/messages/read-all/from/${encodeURIComponent(openKey)}`, {})
        .then(() => window.dispatchEvent(new Event("app:badges-refresh")))
        .catch(() => null);
    }

    readOpenChat();
    document.addEventListener("visibilitychange", readOpenChat);
    return () => document.removeEventListener("visibilitychange", readOpenChat);
  }, [openKey, openUnread]);

  const search = query.trim().toLowerCase();
  const matches = (value) => String(value || "").toLowerCase().includes(search);
  const contactSections = [
    {
      title: labels.departments,
      items: departments.map((department) => describeChat(departmentChat(department.id))).filter((chat) => matches(chat.title)),
    },
    {
      title: labels.people,
      items: (users || [])
        .filter((item) => item.id !== user.id)
        .map((item) => describeChat(item.id))
        .filter((chat) => matches(chat.title))
        .sort((a, b) => a.title.localeCompare(b.title)),
    },
  ];
  const foundChats = chats.filter(
    (chat) => matches(chat.title) || chat.messages.some((message) => matches(message.text) || matches(message.subject))
  );
  const foundKeys = new Set(foundChats.map((chat) => chat.key));
  const sections = isPicking
    ? contactSections
    : search
      ? [
          { title: labels.conversations, items: foundChats },
          ...contactSections.map((section) => ({
            ...section,
            items: section.items.filter((chat) => !foundKeys.has(chat.key)),
          })),
        ]
      : [{ title: labels.conversations, items: chats }];

  function showChat(key) {
    setError("");
    setQuery("");
    setIsPicking(false);
    if (!key) {
      setSearchParams({});
    } else {
      setSearchParams(key === GLOBAL_CHAT || chatDepartmentId(key) ? { chat: key } : { partnerId: key });
    }
  }

  async function sendMessage() {
    const { key, kind } = openChat;
    const text = (drafts[key] || "").trim();
    if (!text || sending) return;

    const setDraft = (value) => setDrafts((current) => ({ ...current, [key]: value }));
    setError("");
    setSending(true);
    try {
      // Only the socket shows a message of the common chat to everybody at once.
      if (kind === "global" && sendRealtime({ type: "chat:send", chatScope: "global", text })) {
        lastGlobalText.current = text;
        setDraft("");
        return;
      }
      await api.post(
        "/api/messages",
        kind === "global"
          ? { chatScope: "global", text }
          : kind === "department"
            ? { departmentId: chatDepartmentId(key), text }
            : { receiverId: key, text }
      );
      setDraft("");
      await loadMessages();
    } catch (sendError) {
      setError(sendError.message);
    } finally {
      setSending(false);
    }
  }

  async function markAllAsRead() {
    try {
      await api.put("/api/messages/read-all/inbox", {});
      window.dispatchEvent(new Event("app:badges-refresh"));
    } catch (readError) {
      toast.error(readError.message);
    }
  }

  const statusLabel =
    socketStatus === "connected" ? labels.online : socketStatus === "connecting" ? labels.connecting : labels.offline;

  return (
    <div className={`page-stack requests-page chat-page ${openChat ? "is-chat-open" : ""}`}>
      <div className="requests-toolbar chat-page__toolbar">
        <h2>{labels.title}</h2>
        <span className={`realtime-pill realtime-pill--${socketStatus}`}>{statusLabel}</span>
        <button
          className={isPicking ? "ghost-button" : "primary-button"}
          type="button"
          onClick={() => {
            setQuery("");
            setIsPicking((value) => !value);
          }}
        >
          {isPicking ? <X size={18} aria-hidden="true" /> : <MessageSquarePlus size={18} aria-hidden="true" />}
          {isPicking ? labels.cancel : labels.newMessage}
        </button>
      </div>

      <div className="chat-split">
        <section className="panel chat-list" aria-label={labels.conversations}>
          <div className="chat-list__search requests-toolbar__search">
            <input
              type="search"
              value={query}
              placeholder={labels.search}
              aria-label={labels.search}
              onChange={(event) => setQuery(event.target.value)}
            />
            {totalUnread && !isPicking ? (
              <button
                className="ghost-button"
                type="button"
                onClick={markAllAsRead}
                aria-label={labels.markAll}
                title={labels.markAll}
              >
                <CheckCheck size={18} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <div className="chat-list__scroll">
            {messages ? (
              <ChatList sections={sections} openKey={openKey} language={language} labels={labels} onOpen={showChat} />
            ) : (
              <PageSkeleton variant="list" rows={5} label={t("common.loading")} />
            )}
          </div>
        </section>

        {openChat && messages ? (
          <ChatView
            chat={openChat}
            draft={drafts[openChat.key] || ""}
            sending={sending}
            error={error}
            language={language}
            labels={labels}
            onDraft={(value) => setDrafts((current) => ({ ...current, [openChat.key]: value }))}
            onSend={sendMessage}
            onBack={() => showChat("")}
          />
        ) : (
          <section className="panel chat-view chat-view--empty">
            <EmptyState title={labels.choose} text={error || labels.chooseText} />
          </section>
        )}
      </div>
    </div>
  );
}
