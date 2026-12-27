import { useLayoutEffect, useRef, useState } from "react";
import { EmptyState } from "../../components/ui/EmptyState";
import { useLanguage } from "../../context/LanguageContext";
import { translateRole, translateUserStatus } from "../../utils/localization";
import { initials } from "../requests/requestUtils";
import { UserEditor } from "./UserEditor";

const GROUPS = [
  ["all", "groupAll", () => true],
  ["teachers", "groupTeachers", (item) => item.roleCode === "TEACHER"],
  ["departments", "groupDepartments", (item) => ["ACADEMIC_OFFICE", "HR", "ACCOUNTANT"].includes(item.roleCode)],
  ["blocked", "groupBlocked", (item) => item.status === "blocked"],
];

const STATUS_TONES = { active: "tag--green", pending: "tag--orange", blocked: "tag--red" };

/** The users on the left, the form of the chosen one on the right. On a phone they replace each other. */
export function UsersTab({ users, drafts, openUserId, labels, onOpen, onDraft, onDropDraft, onChanged }) {
  const { language } = useLanguage();
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const listScroll = useRef(0);
  const wasOpen = useRef(Boolean(openUserId));

  const needle = query.trim().toLowerCase();
  const found = needle
    ? users.filter((item) =>
        [item.fullName, item.username, item.email].some((value) => String(value || "").toLowerCase().includes(needle))
      )
    : users;
  const visible = found.filter(GROUPS.find(([key]) => key === group)[2]);
  const selected = users.find((item) => item.id === openUserId);

  // On a phone the form starts from its top, and the list returns to the place it was left at.
  useLayoutEffect(() => {
    if (wasOpen.current !== Boolean(openUserId) && window.matchMedia("(max-width: 960px)").matches) {
      window.scrollTo(0, openUserId ? 0 : listScroll.current);
    }
    wasOpen.current = Boolean(openUserId);
  }, [openUserId]);

  function open(id) {
    if (!openUserId) {
      listScroll.current = window.scrollY;
    }
    onOpen(id);
  }

  return (
    <>
      <div className="requests-toolbar">
        <div className="request-groups">
          {GROUPS.map(([key, label, matches]) => (
            <button key={key} type="button" aria-pressed={key === group} onClick={() => setGroup(key)}>
              {labels[label]} <span>{found.filter(matches).length}</span>
            </button>
          ))}
        </div>
        <div className="requests-toolbar__search">
          <input
            className="input"
            type="search"
            value={query}
            placeholder={labels.searchUsers}
            aria-label={labels.searchUsers}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      <div className={`requests-split ${openUserId ? "" : "requests-split--single"}`}>
        <section className="panel requests-split__list">
          {visible.length ? (
            <ul className="request-list" aria-label={labels.tabUsers}>
              {visible.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="request-list__item admin-user"
                    aria-current={item.id === openUserId ? "true" : undefined}
                    onClick={() => open(item.id)}
                  >
                    <span className="request-avatar" aria-hidden="true">
                      {initials(item.fullName)}
                    </span>
                    <span className="admin-user__name">
                      <strong>{item.fullName}</strong>
                      <span>{item.username}</span>
                    </span>
                    <span className="admin-user__role">{translateRole(item.roleCode, language)}</span>
                    <span className="admin-user__tags">
                      {drafts[item.id] ? <span className="tag tag--orange">{labels.unsaved}</span> : null}
                      <span className={`tag ${STATUS_TONES[item.status] || ""}`}>
                        {translateUserStatus(item.status, language)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={labels.nothingFound} text={labels.nothingFoundText} />
          )}
        </section>

        {selected ? (
          <UserEditor
            key={selected.id}
            item={selected}
            draft={drafts[selected.id]}
            labels={labels}
            onDraft={(field, value) => onDraft(selected.id, field, value)}
            onDropDraft={() => onDropDraft(selected.id)}
            onChanged={onChanged}
            onClose={() => onOpen(null)}
          />
        ) : openUserId ? (
          <section className="panel request-detail">
            <EmptyState title={labels.nothingFound} />
            <button className="ghost-button" type="button" onClick={() => onOpen(null)}>
              {labels.backToList}
            </button>
          </section>
        ) : null}
      </div>
    </>
  );
}
