import { Fragment, useLayoutEffect, useRef } from "react";
import { ArrowLeft, Check, CheckCheck, SendHorizontal } from "lucide-react";
import { formatDayLabel, formatTime } from "../../utils/dates";
import { readableText } from "../requests/requestUtils";
import { ChatAvatar } from "./ChatAvatar";
import { messageSubject } from "./conversations";

const MAX_TEXT_LENGTH = 5000;
// Closer to the end than this, the reader is following the conversation and new messages scroll into view.
const NEAR_END_PX = 120;

function MessageState({ message, labels }) {
  if (!message.isOwn || message.audienceType === "global") {
    return null;
  }
  if (message.recipients) {
    return <span>{labels.readBy(message.readers, message.recipients)}</span>;
  }
  const label = message.isRead ? labels.read : labels.delivered;
  const Icon = message.isRead ? CheckCheck : Check;
  return (
    <span className="chat-message__state" role="img" aria-label={label} title={label}>
      <Icon size={15} aria-hidden="true" />
    </span>
  );
}

export function ChatView({ chat, draft, sending, error, language, labels, onDraft, onSend, onBack }) {
  const scrollRef = useRef(null);
  const nearEndRef = useRef(true);
  const lastId = chat.messages.at(-1)?.id;

  useLayoutEffect(() => {
    nearEndRef.current = true;
  }, [chat.key]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (nearEndRef.current || chat.messages.at(-1)?.isOwn) {
      box.scrollTop = box.scrollHeight;
    }
  }, [chat.key, lastId]);

  function handleKeyDown(event) {
    // On a touch keyboard Enter starts a new line, the button sends.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      if (!window.matchMedia("(pointer: coarse)").matches) {
        event.preventDefault();
        event.currentTarget.form.requestSubmit();
      }
    }
  }

  return (
    <section className="panel chat-view" aria-label={chat.title}>
      <header className="chat-view__header">
        <button className="icon-button chat-view__back" type="button" onClick={onBack} aria-label={labels.back}>
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <ChatAvatar kind={chat.kind} name={chat.title} avatar={chat.avatar} />
        <div>
          <h3>{chat.title}</h3>
          <p className="muted-text">{chat.hint}</p>
        </div>
      </header>

      <div
        className="chat-view__messages"
        ref={scrollRef}
        tabIndex={0}
        role="log"
        aria-label={chat.title}
        onScroll={(event) => {
          const box = event.currentTarget;
          nearEndRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END_PX;
        }}
      >
        {chat.messages.length ? (
          chat.messages.map((message, index) => {
            const previous = chat.messages[index - 1];
            const day = formatDayLabel(message.createdAt, language);
            const isNewDay = !previous || formatDayLabel(previous.createdAt, language) !== day;
            const subject = messageSubject(message);
            const showAuthor =
              chat.kind === "global" && !message.isOwn && (isNewDay || previous.senderId !== message.senderId);

            return (
              <Fragment key={message.id}>
                {isNewDay ? <p className="chat-view__day">{day}</p> : null}
                <article className={`chat-message ${message.isOwn ? "chat-message--own" : ""}`}>
                  {showAuthor ? <strong className="chat-message__author">{message.senderName}</strong> : null}
                  {!message.isOwn && message.audienceType === "department" ? (
                    <span className="chat-message__author">
                      {message.departmentTitle} · {labels.toDepartment}
                    </span>
                  ) : null}
                  {subject ? <strong>{subject}</strong> : null}
                  <p>{readableText(message.text, labels.unreadable)}</p>
                  <footer>
                    <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                    <MessageState message={message} labels={labels} />
                  </footer>
                </article>
              </Fragment>
            );
          })
        ) : (
          <p className="chat-view__empty">{labels.empty}</p>
        )}
      </div>

      {error ? (
        <p className="form-error chat-view__error" role="alert">
          {error}
        </p>
      ) : null}
      {chat.canWrite ? (
        <form
          className="chat-view__form"
          onSubmit={(event) => {
            event.preventDefault();
            onSend();
          }}
        >
          <textarea
            rows={1}
            value={draft}
            maxLength={MAX_TEXT_LENGTH}
            placeholder={labels.placeholder}
            aria-label={labels.placeholder}
            onChange={(event) => onDraft(event.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button
            className="primary-button"
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label={labels.send}
            title={labels.send}
          >
            <SendHorizontal size={18} aria-hidden="true" />
          </button>
        </form>
      ) : (
        <p className="chat-view__closed">{labels.inactive}</p>
      )}
    </section>
  );
}
