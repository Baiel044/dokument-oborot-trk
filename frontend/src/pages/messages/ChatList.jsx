import { dayGroup, formatDayLabel, formatTime } from "../../utils/dates";
import { readableText } from "../requests/requestUtils";
import { ChatAvatar } from "./ChatAvatar";

function ChatRow({ chat, language, labels, isOpen, onOpen }) {
  const last = chat.messages?.at(-1);

  return (
    <li>
      <button
        type="button"
        className="request-list__item chat-row"
        aria-current={isOpen ? "true" : undefined}
        onClick={() => onOpen(chat.key)}
      >
        <ChatAvatar kind={chat.kind} name={chat.title} avatar={chat.avatar} />
        <span className="chat-row__main">
          <span className="chat-row__line">
            <strong>{chat.title}</strong>
            {last ? (
              <time dateTime={last.createdAt}>
                {dayGroup(last.createdAt) === "today"
                  ? formatTime(last.createdAt)
                  : formatDayLabel(last.createdAt, language)}
              </time>
            ) : null}
          </span>
          <span className="chat-row__line">
            <span className="chat-row__text">
              {last
                ? `${last.isOwn ? `${labels.you}: ` : chat.kind === "global" ? `${last.senderName}: ` : ""}${readableText(
                    last.text,
                    labels.unreadable
                  )}`
                : chat.hint}
            </span>
            {chat.unread ? <span className="requests-toolbar__count">{chat.unread}</span> : null}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Sections of conversations or contacts: [{ title, items }]. */
export function ChatList({ sections, openKey, language, labels, onOpen }) {
  const filled = sections.filter((section) => section.items.length);

  if (!filled.length) {
    return <p className="chat-list__empty">{labels.nothingFound}</p>;
  }

  return filled.map((section) => (
    <section key={section.title}>
      {sections.length > 1 ? <h3 className="chat-list__title">{section.title}</h3> : null}
      <ul className="request-list" aria-label={section.title}>
        {section.items.map((chat) => (
          <ChatRow
            key={chat.key}
            chat={chat}
            language={language}
            labels={labels}
            isOpen={chat.key === openKey}
            onOpen={onOpen}
          />
        ))}
      </ul>
    </section>
  ));
}
