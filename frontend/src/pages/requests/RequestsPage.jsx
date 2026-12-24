import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { useDialog } from "../../context/DialogContext";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { api } from "../../services/api";
import { RequestCard } from "./RequestCard";
import { RequestCreateForm } from "./RequestCreateForm";
import { RequestEditForm } from "./RequestEditForm";
import { RequestFilters } from "./RequestFilters";
import { appendTypeFields, getTypeFields, validateTypeFields } from "./RequestTypeFields";
import { REQUEST_LABELS } from "./requestLabels";
import {
  DEFAULT_ABSENCE_TIME,
  STATUS_REJECTED,
  STATUS_RETURNED,
  STATUS_TO_ACADEMIC_OFFICE,
  STATUS_TO_ACCOUNTING,
  STATUS_TO_HR,
  createEditForm,
  createInitialForm,
  readableText,
} from "./requestUtils";

export function RequestsPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const toast = useToast();
  const ask = useDialog();
  const [searchParams] = useSearchParams();
  const targetRequestId = searchParams.get("request") || "";
  const [requests, setRequests] = useState([]);
  const [requestTypes, setRequestTypes] = useState([]);
  const [requestTypeGroups, setRequestTypeGroups] = useState([]);
  const [requestTypeFields, setRequestTypeFields] = useState(null);
  const [requestStatuses, setRequestStatuses] = useState([]);
  const [filters, setFilters] = useState({
    status: "",
    type: "",
    recipientRole: "",
    official: "",
    query: "",
    dateFrom: "",
    dateTo: "",
  });
  const [form, setForm] = useState(() => createInitialForm(language, user));
  const [editingRequestId, setEditingRequestId] = useState("");
  const [editForm, setEditForm] = useState(null);
  const [editFieldErrors, setEditFieldErrors] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [requestsLoaded, setRequestsLoaded] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const labels = REQUEST_LABELS[language] || REQUEST_LABELS.ky;

  const directorRoutes = [
    {
      label: t("requests.routeAcademic"),
      shortLabel: labels.routeActions.ACADEMIC_OFFICE,
      status: STATUS_TO_ACADEMIC_OFFICE,
      nextRoleCode: "ACADEMIC_OFFICE",
    },
    {
      label: t("requests.routeHr"),
      shortLabel: labels.routeActions.HR,
      status: STATUS_TO_HR,
      nextRoleCode: "HR",
    },
    {
      label: t("requests.routeAccounting"),
      shortLabel: labels.routeActions.ACCOUNTANT,
      status: STATUS_TO_ACCOUNTING,
      nextRoleCode: "ACCOUNTANT",
    },
    {
      label: t("requests.routeBack"),
      shortLabel: labels.routeActions.TEACHER,
      status: STATUS_RETURNED,
      nextRoleCode: "TEACHER",
    },
  ];

  useEffect(() => {
    loadPage();
  }, [
    filters.status,
    filters.type,
    filters.recipientRole,
    filters.official,
    filters.query,
    filters.dateFrom,
    filters.dateTo,
  ]);

  useEffect(() => {
    setForm((current) => {
      if (!Object.values(DEFAULT_ABSENCE_TIME).includes(current.absenceTime)) {
        return current;
      }

      return {
        ...current,
        absenceTime: DEFAULT_ABSENCE_TIME[language] || DEFAULT_ABSENCE_TIME.ky,
      };
    });
  }, [language]);

  function validateRequestForm(values) {
    const errors = {};

    if (!values.type.trim()) {
      errors.type = t("requests.typeRequired");
    }

    if (!values.documentTitle.trim()) {
      errors.documentTitle = t("requests.documentTitleRequired");
    }

    if (!values.reason.trim()) {
      errors.reason = t("requests.reasonRequired");
    }

    Object.assign(errors, validateTypeFields(getTypeFields(requestTypeFields, values.type), values, t));

    return errors;
  }

  async function loadPage() {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.type) params.set("type", filters.type);
    if (filters.recipientRole) params.set("recipientRole", filters.recipientRole);
    if (filters.official) params.set("official", filters.official);
    if (filters.query.trim()) params.set("q", filters.query.trim());
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);

    const requestsUrl = params.toString() ? `/api/requests?${params.toString()}` : "/api/requests";
    try {
      const [requestsData, catalogs] = await Promise.all([api.get(requestsUrl), api.get("/api/meta/catalogs")]);
      setRequests(requestsData.requests);
      setRequestTypes(catalogs.requestTypes);
      setRequestTypeGroups(catalogs.requestTypeGroups || []);
      setRequestTypeFields(catalogs.requestTypeFields || null);
      setRequestStatuses(catalogs.requestStatuses || []);
    } catch (loadError) {
      toast.error(loadError.message || t("common.requestError"));
    } finally {
      setRequestsLoaded(true);
    }
  }

  function updateField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!current[name]) {
        return current;
      }

      const nextErrors = { ...current };
      delete nextErrors[name];
      return nextErrors;
    });
  }

  function updateEditField(name, value) {
    setEditForm((current) => ({ ...current, [name]: value }));
    setEditFieldErrors((current) => {
      if (!current[name]) {
        return current;
      }

      const nextErrors = { ...current };
      delete nextErrors[name];
      return nextErrors;
    });
  }

  function updateFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function resetFilters() {
    setFilters({
      status: "",
      type: "",
      recipientRole: "",
      official: "",
      query: "",
      dateFrom: "",
      dateTo: "",
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const validationErrors = validateRequestForm(form);
    if (Object.keys(validationErrors).length) {
      setFieldErrors(validationErrors);
      setError(t("requests.fillRequired"));
      return;
    }

    try {
      const payload = new FormData();
      payload.append("type", form.type.trim());
      payload.append("documentTitle", form.documentTitle.trim());
      payload.append("reason", form.reason.trim());
      payload.append("comment", form.comment.trim());
      appendTypeFields(payload, getTypeFields(requestTypeFields, form.type), form);
      payload.append("status", form.status);

      if (form.attachment) {
        payload.append("attachment", form.attachment);
      }

      await api.post("/api/requests", payload);
      setForm(createInitialForm(language, user));
      setFieldErrors({});
      toast.success(t("requests.success"));
      loadPage();
      window.dispatchEvent(new Event("app:badges-refresh"));
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function routeDocument(requestItem, route) {
    const answer = await ask({
      title: route.label,
      text: requestItem.documentTitle,
      confirmLabel: labels.routeSend,
      fields: [
        { name: "comment", label: t("requests.directorPrompt"), value: requestItem.directorComment || "", multiline: true },
        { name: "signature", label: t("requests.signaturePrompt"), value: user.fullName },
      ],
    });
    if (!answer) {
      return;
    }
    const directorComment = answer.comment;
    const signatureName = answer.signature.trim() || user.fullName;

    try {
      await api.put(`/api/requests/${requestItem.id}/status`, {
        status: route.status,
        nextRoleCode: route.nextRoleCode,
        directorComment,
        signatureName,
      });
    } catch (actionError) {
      toast.error(actionError.message || t("common.requestError"));
      return;
    }

    toast.success(t("toast.routed"));
    loadPage();
    window.dispatchEvent(new Event("app:badges-refresh"));
  }

  async function approveDocument(requestItem) {
    const answer = await ask({
      title: t("requests.approve"),
      text: requestItem.documentTitle,
      confirmLabel: t("requests.approve"),
      fields: [
        { name: "comment", label: t("requests.directorPrompt"), value: requestItem.directorComment || "", multiline: true },
        { name: "signature", label: t("requests.signaturePrompt"), value: user.fullName },
      ],
    });
    if (!answer) {
      return;
    }
    const directorComment = answer.comment;
    const signatureName = answer.signature.trim() || user.fullName;

    try {
      await api.put(`/api/requests/${requestItem.id}/status`, {
        status: "Директор кол койду",
        nextRoleCode: "DIRECTOR",
        directorComment,
        signatureName,
      });
    } catch (actionError) {
      toast.error(actionError.message || t("common.requestError"));
      return;
    }

    toast.stamp(t("toast.stamp"), t("toast.approved"));
    loadPage();
    window.dispatchEvent(new Event("app:badges-refresh"));
  }

  async function submitRequest(requestItem) {
    const answer = await ask({
      title: t("requests.sendToDirector"),
      text: requestItem.documentTitle,
      confirmLabel: t("requests.sendToDirector"),
      fields: [
        { name: "comment", label: t("requests.resubmitPrompt"), value: requestItem.comment || "", multiline: true },
      ],
    });
    if (!answer) {
      return;
    }
    const comment = answer.comment;

    try {
      await api.put(`/api/requests/${requestItem.id}/submit`, { comment });
    } catch (actionError) {
      toast.error(actionError.message || t("common.requestError"));
      return;
    }

    toast.success(t("toast.resubmitted"));
    loadPage();
    window.dispatchEvent(new Event("app:badges-refresh"));
  }

  function startEditRequest(requestItem) {
    setError("");
    setEditingRequestId(requestItem.id);
    setEditForm(createEditForm(requestItem));
    setEditFieldErrors({});
  }

  function cancelEditRequest() {
    setEditingRequestId("");
    setEditForm(null);
    setEditFieldErrors({});
  }

  async function saveEditedRequest(event, requestItem) {
    event.preventDefault();
    setError("");

    const validationErrors = validateRequestForm(editForm);
    if (Object.keys(validationErrors).length) {
      setEditFieldErrors(validationErrors);
      setError(t("requests.fillRequired"));
      return;
    }

    try {
      const payload = new FormData();
      payload.append("type", editForm.type.trim());
      payload.append("documentTitle", editForm.documentTitle.trim());
      payload.append("reason", editForm.reason.trim());
      payload.append("comment", editForm.comment.trim());
      appendTypeFields(payload, getTypeFields(requestTypeFields, editForm.type), editForm);

      if (editForm.attachment) {
        payload.append("attachment", editForm.attachment);
      }

      await api.put(`/api/requests/${requestItem.id}`, payload);
      setEditingRequestId("");
      setEditForm(null);
      setEditFieldErrors({});
      toast.success(labels.editSuccess);
      loadPage();
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function completeRequest(requestItem) {
    const answer = await ask({
      title: t("requests.markCompleted"),
      text: requestItem.documentTitle,
      confirmLabel: t("requests.markCompleted"),
      fields: [
        { name: "comment", label: t("requests.completePrompt"), value: requestItem.completedComment || "", multiline: true },
      ],
    });
    if (!answer) {
      return;
    }
    const comment = answer.comment;

    try {
      await api.put(`/api/requests/${requestItem.id}/complete`, { comment });
    } catch (actionError) {
      toast.error(actionError.message || t("common.requestError"));
      return;
    }

    toast.success(t("toast.completed"));
    loadPage();
    window.dispatchEvent(new Event("app:badges-refresh"));
  }

  function askToDeleteRequest(requestItem) {
    setDeleteError("");
    setDeleteCandidate(requestItem);
  }

  async function confirmDeleteRequest() {
    setDeleteError("");
    setIsDeleting(true);

    try {
      await api.delete(`/api/requests/${deleteCandidate.id}`);
      setRequests((current) => current.filter((item) => item.id !== deleteCandidate.id));
      setDeleteCandidate(null);
      toast.success(t("toast.requestDeleted"));
      window.dispatchEvent(new Event("app:badges-refresh"));
    } catch (submitError) {
      setDeleteError(submitError.message || labels.deleteError);
    } finally {
      setIsDeleting(false);
    }
  }

  async function returnBeforeSignature(requestItem) {
    const answer = await ask({
      title: t("requests.returnForRevision"),
      text: requestItem.documentTitle,
      confirmLabel: t("requests.returnForRevision"),
      fields: [
        { name: "comment", label: t("requests.directorPrompt"), value: requestItem.directorComment || "", multiline: true },
      ],
    });
    if (!answer) {
      return;
    }
    const directorComment = answer.comment;

    try {
      await api.put(`/api/requests/${requestItem.id}/status`, {
        status: STATUS_RETURNED,
        nextRoleCode: "TEACHER",
        directorComment,
      });
    } catch (actionError) {
      toast.error(actionError.message || t("common.requestError"));
      return;
    }

    toast.success(t("toast.returned"));
    loadPage();
    window.dispatchEvent(new Event("app:badges-refresh"));
  }

  async function rejectRequest(requestItem) {
    const answer = await ask({
      title: t("requests.reject"),
      text: requestItem.documentTitle,
      confirmLabel: t("requests.reject"),
      tone: "danger",
      fields: [
        { name: "comment", label: t("requests.rejectPrompt"), value: requestItem.directorComment || "", multiline: true },
      ],
    });
    if (!answer) {
      return;
    }
    const directorComment = answer.comment;

    try {
      await api.put(`/api/requests/${requestItem.id}/status`, {
        status: STATUS_REJECTED,
        directorComment,
      });
    } catch (actionError) {
      toast.error(actionError.message || t("common.requestError"));
      return;
    }

    toast.success(t("toast.rejected"));
    loadPage();
    window.dispatchEvent(new Event("app:badges-refresh"));
  }

  async function openRequestFile(filePath) {
    setError("");

    try {
      await api.openFile(filePath);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  const canCreateAppeal = user.roleCode === "TEACHER";
  const catalogs = { types: requestTypes, groups: requestTypeGroups, fields: requestTypeFields };
  const cardActions = {
    openFile: openRequestFile,
    reject: rejectRequest,
    approve: approveDocument,
    returnForRevision: returnBeforeSignature,
    edit: startEditRequest,
    submit: submitRequest,
    complete: completeRequest,
    remove: askToDeleteRequest,
    route: routeDocument,
  };

  return (
    <div className="page-stack">
      {canCreateAppeal ? (
        <RequestCreateForm
          form={form}
          errors={fieldErrors}
          error={error}
          catalogs={catalogs}
          groupFromProfile={user.curatorGroup || ""}
          onChange={updateField}
          onSubmit={handleSubmit}
        />
      ) : null}

      <section className="panel requests-list-panel">
        <div className="panel__header requests-list-panel__header">
          <h3>{labels.listTitle}</h3>
          {canCreateAppeal ? (
            <button className="primary-button request-create-button" type="submit" form="request-create-form">
              {labels.createNew}
            </button>
          ) : null}
          <span className="tag">
            {labels.found}: {requestsLoaded ? requests.length : "…"}
          </span>
        </div>

        <RequestFilters
          filters={filters}
          statuses={requestStatuses}
          catalogs={catalogs}
          labels={labels}
          onChange={updateFilter}
          onReset={resetFilters}
        />

        <div className="requests-table-head" aria-hidden="true">
          <span>{labels.tableNo}</span>
          <span>{labels.tableTitle}</span>
          <span>{labels.tableAuthor}</span>
          <span>{labels.tableStatus}</span>
          <span>{labels.tableDate}</span>
          <span>{labels.tableRecipient}</span>
          <span />
        </div>

        {!requestsLoaded ? (
          <PageSkeleton variant="list" rows={4} label={t("common.loading")} />
        ) : requests.length ? (
          requests.map((item) => (
            <RequestCard
              key={item.id}
              item={item}
              user={user}
              highlighted={targetRequestId === item.id}
              labels={labels}
              typeFields={requestTypeFields}
              directorRoutes={directorRoutes}
              actions={cardActions}
            >
              {editingRequestId === item.id && editForm ? (
                <RequestEditForm
                  item={item}
                  form={editForm}
                  errors={editFieldErrors}
                  catalogs={catalogs}
                  labels={labels}
                  onChange={updateEditField}
                  onSubmit={(event) => saveEditedRequest(event, item)}
                  onCancel={cancelEditRequest}
                />
              ) : null}
            </RequestCard>
          ))
        ) : (
          <EmptyState title={t("requests.noDocuments")} text={t("requests.noDocumentsText")} />
        )}
      </section>

      {deleteCandidate ? (
        <div className="document-modal-backdrop" role="presentation" onClick={() => setDeleteCandidate(null)}>
          <section
            className="document-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="request-delete-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="request-delete-title">{labels.deleteTitle}</h2>
            <p>
              <strong>{readableText(deleteCandidate.documentTitle, labels.defaultTitle)}</strong>
              <br />
              {readableText(deleteCandidate.authorName, labels.employee)}
            </p>
            <p>{labels.deleteQuestion}</p>
            <small>
              {labels.deleteWarning} {deleteCandidate.isOfficial ? labels.deleteOfficialNote : ""}
            </small>
            {deleteError ? <p className="form-error">{deleteError}</p> : null}
            <div className="document-confirm-modal__actions">
              <button className="ghost-button" type="button" onClick={() => setDeleteCandidate(null)}>
                {labels.deleteCancel}
              </button>
              <button className="danger-button" type="button" onClick={confirmDeleteRequest} disabled={isDeleting}>
                {labels.delete}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
