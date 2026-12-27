import { useState } from "react";
import { Check, UserCheck, X } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { useDialog } from "../../context/DialogContext";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { translateDepartment, translateRole } from "../../utils/localization";
import { formatShortDate, initials } from "../requests/requestUtils";

/** New registrations that wait for an administrator. */
export function PendingTab({ users, labels, onChanged }) {
  const { language, t } = useLanguage();
  const toast = useToast();
  const ask = useDialog();
  const [busyId, setBusyId] = useState(null);

  async function run(item, request, message) {
    setBusyId(item.id);
    try {
      await request();
      toast.success(message);
      await onChanged();
      window.dispatchEvent(new Event("app:badges-refresh"));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function reject(item) {
    const answer = await ask({
      title: labels.confirmReject,
      text: item.fullName,
      confirmLabel: labels.reject,
      tone: "danger",
      fields: [{ name: "reason", label: labels.rejectReason, value: "", multiline: true }],
    });
    if (answer) {
      await run(item, () => api.post(`/api/users/${item.id}/reject`, { reason: answer.reason }), labels.rejected);
    }
  }

  if (!users.length) {
    return (
      <section className="panel">
        <EmptyState icon={UserCheck} title={t("admin.noPendingUsers")} />
      </section>
    );
  }

  return users.map((item) => (
    <article className="panel admin-pending" key={item.id}>
      <span className="request-avatar" aria-hidden="true">
        {initials(item.fullName)}
      </span>
      <div>
        <h3>{item.fullName}</h3>
        <p className="muted-text">
          {[
            translateRole(item.roleCode, language),
            translateDepartment(item.departmentId, language),
            item.email,
            item.phone,
            formatShortDate(item.createdAt),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="request-detail__tags">
        <button
          className="primary-button request-action--approve"
          type="button"
          disabled={busyId === item.id}
          onClick={() => run(item, () => api.post(`/api/users/${item.id}/approve`, {}), labels.approved)}
        >
          <Check size={18} aria-hidden="true" />
          {t("users.approve")}
        </button>
        <button
          className="ghost-button request-action--reject"
          type="button"
          disabled={busyId === item.id}
          onClick={() => reject(item)}
        >
          <X size={18} aria-hidden="true" />
          {labels.reject}
        </button>
      </div>
    </article>
  ));
}
