import { useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useDialog } from "../../context/DialogContext";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { translateDepartment, translateRole, translateUserStatus } from "../../utils/localization";
import { initials } from "../requests/requestUtils";

const ROLES = ["ADMIN", "DIRECTOR", "ACADEMIC_OFFICE", "HR", "ACCOUNTANT", "TEACHER"];
const DEPARTMENTS = ["general", "teaching", "academic-office", "hr", "accounting", "it"];
const STATUSES = ["active", "pending", "blocked"];

function savedValues(item) {
  return {
    fullName: item.fullName || "",
    email: item.email || "",
    phone: item.phone || "",
    username: item.username || "",
    password: "",
    position: item.position || "",
    curatorGroup: item.curatorGroup || "",
    departmentId: item.departmentId || "general",
    roleCode: item.roleCode || "TEACHER",
    status: item.status || "pending",
  };
}

/** The form of one user. `draft` holds only the fields that were changed and not saved yet. */
export function UserEditor({ item, draft, labels, onDraft, onDropDraft, onChanged, onClose }) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const toast = useToast();
  const ask = useDialog();
  const [busy, setBusy] = useState(false);
  const values = { ...savedValues(item), ...draft };

  async function run(request, message) {
    setBusy(true);
    try {
      await request();
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (await run(() => api.put(`/api/users/${item.id}`, values), labels.saved)) {
      await onChanged();
      onDropDraft();
    }
  }

  async function disableTwoFactor() {
    const answer = await ask({
      title: labels.twoFactorOff,
      text: `${item.fullName}. ${labels.twoFactorOffText}`,
      confirmLabel: labels.twoFactorOff,
      tone: "danger",
    });
    if (answer && (await run(() => api.delete(`/api/users/${item.id}/two-factor`), labels.twoFactorDisabled))) {
      await onChanged();
    }
  }

  async function remove() {
    const answer = await ask({
      title: labels.confirmDelete,
      text: item.fullName,
      confirmLabel: labels.confirmDelete,
      tone: "danger",
    });
    if (answer && (await run(() => api.delete(`/api/users/${item.id}`), labels.deleted))) {
      onDropDraft();
      onClose();
      await onChanged();
    }
  }

  function input(name, props = {}) {
    return (
      <label className="field">
        <span className="field-label">{labels[name === "username" ? "login" : name]}</span>
        <input
          className="input"
          autoComplete="off"
          value={values[name]}
          onChange={(event) => onDraft(name, event.target.value)}
          {...props}
        />
      </label>
    );
  }

  function select(name, label, options, translate) {
    return (
      <label className="field">
        <span className="field-label">{label}</span>
        <select value={values[name]} onChange={(event) => onDraft(name, event.target.value)}>
          {options.map((option) => (
            <option key={option} value={option}>
              {translate(option, language)}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <form className="panel request-detail admin-editor" onSubmit={save} aria-label={item.fullName}>
      <button className="ghost-button request-detail__back" type="button" onClick={onClose}>
        <ArrowLeft size={18} aria-hidden="true" />
        {labels.backToList}
      </button>

      <div className="request-detail__author">
        <span className="request-avatar" aria-hidden="true">
          {initials(item.fullName)}
        </span>
        <div>
          <h3>{item.fullName}</h3>
          <span>
            {translateRole(item.roleCode, language)} · {translateUserStatus(item.status, language)}
          </span>
        </div>
        <button className="icon-button admin-editor__close" type="button" aria-label={labels.close} onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <h4>{labels.sectionInfo}</h4>
      <div className="form-grid">
        {input("fullName", { required: true })}
        {input("phone", { type: "tel" })}
        {input("email", { type: "email", required: true })}
        {input("curatorGroup", { maxLength: 60, placeholder: "ПОВ-1-24" })}
      </div>

      <h4>{labels.sectionWork}</h4>
      <div className="form-grid">
        {select("roleCode", labels.role, ROLES, translateRole)}
        {select("departmentId", labels.department, DEPARTMENTS, translateDepartment)}
        {input("position")}
        {select("status", labels.status, STATUSES, translateUserStatus)}
      </div>

      <h4>{labels.sectionLogin}</h4>
      <div className="form-grid">
        {input("username", { required: true })}
        {input("password", {
          type: "password",
          minLength: 8,
          autoComplete: "new-password",
          placeholder: labels.passwordPlaceholder,
        })}
      </div>
      <p className="muted-text">{labels.passwordNote}</p>

      <div className="request-detail__actions">
        <button className="primary-button" type="submit" disabled={busy}>
          {labels.save}
        </button>
        {item.twoFactorEnabled ? (
          <button className="ghost-button" type="button" disabled={busy} onClick={disableTwoFactor}>
            {labels.twoFactorOff}
          </button>
        ) : null}
        <button
          className="ghost-button request-action--reject"
          type="button"
          disabled={busy || item.id === user.id}
          onClick={remove}
        >
          {labels.delete}
        </button>
      </div>
    </form>
  );
}
