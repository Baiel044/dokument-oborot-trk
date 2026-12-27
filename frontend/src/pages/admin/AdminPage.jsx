import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { AuditTab } from "./AuditTab";
import { BackupPanel } from "./BackupPanel";
import { CreateUserPanel } from "./CreateUserPanel";
import { PendingTab } from "./PendingTab";
import { StoragePanel } from "./StoragePanel";
import { UsersTab } from "./UsersTab";
import { adminLabels } from "./adminLabels";

const TABS = [
  ["users", "tabUsers"],
  ["pending", "tabPending"],
  ["audit", "tabAudit"],
  ["system", "tabSystem"],
];

export function AdminPage() {
  const { language, t } = useLanguage();
  const toast = useToast();
  const labels = adminLabels[language] || adminLabels.ky;
  // The address keeps the open tab, user and form, so the browser's back button works.
  const [searchParams, setSearchParams] = useSearchParams();
  const [users, setUsers] = useState(null);
  // Edits that are not saved yet, by user: they stay when another user or tab is opened.
  const [drafts, setDrafts] = useState({});

  const tab = TABS.some(([key]) => key === searchParams.get("tab")) ? searchParams.get("tab") : "users";
  const openUserId = tab === "users" ? searchParams.get("user") : null;
  const isCreating = tab === "users" && searchParams.get("new") === "1";
  const pendingUsers = (users || []).filter((item) => item.status === "pending");

  // On a phone the tabs do not fit: the open one is always scrolled into view.
  const tabsRef = useRef(null);
  useEffect(() => {
    tabsRef.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab]);

  useEffect(() => {
    loadUsers();
  }, []);

  async function loadUsers() {
    try {
      setUsers((await api.get("/api/users")).users);
    } catch (error) {
      setUsers((current) => current || []);
      toast.error(error.message);
    }
  }

  function changeDraft(userId, field, value) {
    setDrafts((current) => ({ ...current, [userId]: { ...current[userId], [field]: value } }));
  }

  function dropDraft(userId) {
    setDrafts(({ [userId]: _dropped, ...rest }) => rest);
  }

  function renderTab() {
    if (tab === "system") {
      return (
        <div className="admin-system">
          <BackupPanel />
          <StoragePanel />
        </div>
      );
    }
    if (!users) {
      return (
        <section className="panel">
          <PageSkeleton variant="list" rows={5} label={t("common.loading")} />
        </section>
      );
    }
    if (tab === "audit") {
      return <AuditTab users={users} labels={labels} />;
    }
    if (tab === "pending") {
      return <PendingTab users={pendingUsers} labels={labels} onChanged={loadUsers} />;
    }
    if (isCreating) {
      return <CreateUserPanel language={language} onCreated={loadUsers} onClose={() => setSearchParams({})} />;
    }
    return (
      <UsersTab
        users={users}
        drafts={drafts}
        openUserId={openUserId}
        labels={labels}
        onOpen={(id) => setSearchParams(id ? { user: id } : {})}
        onDraft={changeDraft}
        onDropDraft={dropDraft}
        onChanged={loadUsers}
      />
    );
  }

  return (
    <div className={`page-stack requests-page admin-page ${openUserId ? "is-request-open" : ""}`}>
      <div className="requests-toolbar admin-heading">
        <h2>{labels.title}</h2>
        {tab === "users" && !isCreating ? (
          <button className="btn btn-primary" type="button" onClick={() => setSearchParams({ new: "1" })}>
            <UserPlus size={18} aria-hidden="true" />
            {labels.addUser}
          </button>
        ) : null}
      </div>

      <nav className="admin-tabs" ref={tabsRef} aria-label={labels.sections}>
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-current={key === tab ? "page" : undefined}
            onClick={() => setSearchParams(key === "users" ? {} : { tab: key })}
          >
            {labels[label]}
            {key === "pending" && pendingUsers.length ? <span>{pendingUsers.length}</span> : null}
          </button>
        ))}
      </nav>

      {renderTab()}
    </div>
  );
}
