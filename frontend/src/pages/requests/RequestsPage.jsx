import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Pagination } from "../../components/ui/Pagination";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { useDialog } from "../../context/DialogContext";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { api } from "../../services/api";
import { RequestCreateForm } from "./RequestCreateForm";
import { RequestEditForm } from "./RequestEditForm";
import { RequestDetail } from "./RequestDetail";
import { RequestFilters } from "./RequestFilters";
import { RequestList } from "./RequestList";
import { appendTypeFields, getTypeFields, validateTypeFields } from "./RequestTypeFields";
import { REQUEST_LABELS } from "./requestLabels";
import {
  DEFAULT_ABSENCE_TIME,
  DRAFT_STATUS,
  STATUS_REJECTED,
  STATUS_RETURNED,
  STATUS_SIGNED,
  STATUS_TO_ACADEMIC_OFFICE,
  STATUS_TO_ACCOUNTING,
  STATUS_TO_HR,
  createEditForm,
  createInitialForm,
  readableText,
} from "./requestUtils";

const PAGE_SIZE = 20;
const EMPTY_FILTERS = { group: "", status: "", type: "", recipientRole: "", official: "", query: "", dateFrom: "", dateTo: "" };
const PANEL_FILTERS = ["status", "type", "recipientRole", "official", "dateFrom", "dateTo"];

export function RequestsPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const toast = useToast();
  const ask = useDialog();
  const [searchParams, setSearchParams] = useSearchParams();
  // The opened request lives in the address, so "back" on a phone returns to the list.
  const openId = searchParams.get("request") || "";
  const canCreate = user.roleCode === "TEACHER";
  const canReview = ["DIRECTOR", "ADMIN"].includes(user.roleCode);
  const isCreating = canCreate && searchParams.get("new") === "1";
  // A request opened by a link: the server returns the page that contains it.
  const [focus, setFocus] = useState({ id: openId });
  // The opened request when it is not in the shown list: just approved, or found only by its link.
  const [extraRequest, setExtraRequest] = useState(null);
  const [counts, setCounts] = useState({});
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const [requests, setRequests] = useState([]);
  const [total, setTotal] = useState(0);
  // Page 0: not chosen yet, the server opens the page with the focused request.
  const [page, setPage] = useState(0);
  const [requestTypes, setRequestTypes] = useState([]);
  const [requestTypeGroups, setRequestTypeGroups] = useState([]);
  const [requestTypeFields, setRequestTypeFields] = useState(null);
  const [requestStatuses, setRequestStatuses] = useState([]);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, group: canReview && !openId ? "review" : "" });
  const [form, setForm] = useState(() => createInitialForm(language, user));
  const [editingRequestId, setEditingRequestId] = useState("");
  const [editForm, setEditForm] = useState(null);
  const [editFieldErrors, setEditFieldErrors] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [editError, setEditError] = useState("");
  const lastLoad = useRef(0);
  const listScroll = useRef(0);
  const [shownPage, setShownPage] = useState(1);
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
    filters.group,
    filters.status,
    filters.type,
    filters.recipientRole,
    filters.official,
    filters.query,
    filters.dateFrom,
    filters.dateTo,
    page,
    focus,
  ]);

  // A link to a request that is not on the screen: look for it among all of them.
  useEffect(() => {
    const isShown = openId === extraRequest?.id || requests.some((item) => item.id === openId);
    const isLoading = !requestsLoaded && openId === focus.id;
    if (openId && !isShown && !isLoading) {
      setFilters(EMPTY_FILTERS);
      setPage(0);
      setFocus({ id: openId });
    }
  }, [openId]);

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
    if (filters.group) params.set("group", filters.group);
    if (filters.status) params.set("status", filters.status);
    if (filters.type) params.set("type", filters.type);
    if (filters.recipientRole) params.set("recipientRole", filters.recipientRole);
    if (filters.official) params.set("official", filters.official);
    if (filters.query.trim()) params.set("q", filters.query.trim());
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);

    params.set("limit", PAGE_SIZE);
    if (page) {
      params.set("page", page);
    } else if (focus.id) {
      params.set("focus", focus.id);
    }

    // A slow answer to an earlier filter must not replace the newer list.
    lastLoad.current += 1;
    const load = lastLoad.current;
    try {
      const [requestsData, catalogs] = await Promise.all([
        api.get(`/api/requests?${params.toString()}`),
        api.get("/api/meta/catalogs"),
      ]);
      if (load !== lastLoad.current) {
        return;
      }
      setRequests(requestsData.requests);
      setCounts(requestsData.counts || {});
      setTotal(requestsData.total ?? requestsData.requests.length);
      setPage((current) => (current ? requestsData.page || 1 : current));
      setShownPage(requestsData.page || 1);
      setRequestTypes(catalogs.requestTypes);
      setRequestTypeGroups(catalogs.requestTypeGroups || []);
      setRequestTypeFields(catalogs.requestTypeFields || null);
      setRequestStatuses(catalogs.requestStatuses || []);
      if (!page && focus.id && !requestsData.requests.some((item) => item.id === focus.id)) {
        // Already passed on to someone else, but the link still opens it for those who may see it.
        const found = await api.get(`/api/requests/${encodeURIComponent(focus.id)}`).catch(() => null);
        if (found && load === lastLoad.current) {
          setExtraRequest(found.request);
        }
      }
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

  function chooseGroup(group) {
    updateFilter("group", group);
    setExtraRequest(null);
    if (openId) {
      closeRequest();
    }
  }

  function changePage(nextPage) {
    setPage(nextPage);
    setExtraRequest(null);
    if (openId) {
      closeRequest();
    }
  }

  function openRequest(item) {
    // On a wide screen going through the list must not fill the browser history.
    setSearchParams({ request: item.id }, { replace: Boolean(openId) });
    listScroll.current = window.scrollY;
  }

  function closeRequest() {
    setSearchParams({}, { replace: true });
  }

  /** The list after an action; the request that left it gives its place to the next one. */
  function afterAction() {
    setExtraRequest(null);
    if (openId) {
      closeRequest();
    }
    loadPage();
    window.dispatchEvent(new Event("app:badges-refresh"));
  }

  function updateFilter(name, value) {
    setPage(1);
    // A status may belong to another tab, so it is looked for in all of them.
    setFilters((current) => ({ ...current, ...(name === "status" && value ? { group: "" } : {}), [name]: value }));
  }

  function resetFilters() {
    setPage(1);
    setFilters((current) => ({ ...EMPTY_FILTERS, group: current.group, query: current.query }));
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
      toast.success(form.status === DRAFT_STATUS ? labels.draftSaved : t("requests.success"));
      setPage(1);
      setFilters(EMPTY_FILTERS);
      afterAction();
      closeRequest();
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
    afterAction();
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

    let approved;
    try {
      const result = await api.put(`/api/requests/${requestItem.id}/status`, {
        status: STATUS_SIGNED,
        nextRoleCode: "DIRECTOR",
        directorComment,
        signatureName,
      });
      approved = result.request;
    } catch (actionError) {
      toast.error(actionError.message || t("common.requestError"));
      return;
    }

    toast.stamp(t("toast.stamp"), t("toast.approved"));
    // Stays open although it leaves "waiting for me": the next step is to send it to a department.
    setExtraRequest(approved);
    setSearchParams({ request: approved.id }, { replace: true });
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
    afterAction();
  }

  function startEditRequest(requestItem) {
    setEditError("");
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
    const sendNow = event.nativeEvent.submitter?.value === "send";
    setEditError("");

    const validationErrors = validateRequestForm(editForm);
    if (Object.keys(validationErrors).length) {
      setEditFieldErrors(validationErrors);
      setEditError(t("requests.fillRequired"));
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
      if (sendNow) {
        await api.put(`/api/requests/${requestItem.id}/submit`, { comment: editForm.comment.trim() });
      }
      cancelEditRequest();
      if (sendNow) {
        toast.success(t("toast.resubmitted"));
        afterAction();
      } else {
        toast.success(labels.editSuccess);
        setExtraRequest(null);
        loadPage();
      }
    } catch (submitError) {
      setEditError(submitError.message);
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
    afterAction();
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
      setDeleteCandidate(null);
      toast.success(t("toast.requestDeleted"));
      afterAction();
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
    afterAction();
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
    afterAction();
  }

  async function openRequestFile(filePath) {
    try {
      await api.openFile(filePath);
    } catch (openError) {
      toast.error(openError.message);
    }
  }

  const opened = [...requests, extraRequest].find((item) => item && item.id === openId);
  // A wide screen always shows a request next to the list; a phone shows the list until one is opened.
  const selected = opened || requests[0];
  const isOpened = Boolean(opened);

  // On a phone the request replaces the list: it starts at its top, and the list comes back where it was.
  useLayoutEffect(() => {
    if (window.matchMedia("(max-width: 960px)").matches) {
      window.scrollTo(0, isOpened ? 0 : listScroll.current);
    }
  }, [isOpened]);

  const groups = canReview ? labels.groups : canCreate ? labels.teacherGroups : null;
  const activeFilters = PANEL_FILTERS.filter((name) => filters[name]).length;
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

  const nothingWaiting = canReview && filters.group === "review" && !filters.query.trim() && !activeFilters;
  const emptyList = (
    <EmptyState
      title={nothingWaiting ? labels.nothingWaiting : t("requests.noDocuments")}
      text={nothingWaiting ? labels.nothingWaitingText : t("requests.noDocumentsText")}
    />
  );

  if (isCreating) {
    return (
      <div className="page-stack">
        <RequestCreateForm
          form={form}
          errors={fieldErrors}
          error={error}
          catalogs={catalogs}
          groupFromProfile={user.curatorGroup || ""}
          labels={labels}
          onChange={updateField}
          onSubmit={handleSubmit}
          onCancel={closeRequest}
        />
      </div>
    );
  }

  return (
    <div className={`page-stack requests-page ${opened ? "is-request-open" : ""}`}>
      <div className="requests-toolbar">
        <h2>{labels.listTitle}</h2>
        {canCreate ? (
          <button className="primary-button" type="button" onClick={() => setSearchParams({ new: "1" })}>
            {labels.createNew}
          </button>
        ) : null}

        {groups ? (
          <div className="request-groups" role="group" aria-label={labels.groupsLabel}>
            {Object.entries(groups)
              .filter(([key]) => !(canReview && key === "draft"))
              .map(([key, label]) => {
                const group = key === "all" ? "" : key;
                return (
                  <button key={key} type="button" aria-pressed={filters.group === group} onClick={() => chooseGroup(group)}>
                    {label}
                    <span>{counts[key] ?? "…"}</span>
                  </button>
                );
              })}
          </div>
        ) : null}

        <div className="requests-toolbar__search">
          <input
            type="search"
            value={filters.query}
            onChange={(event) => updateFilter("query", event.target.value)}
            placeholder={labels.queryPlaceholder}
            aria-label={labels.query}
          />
          <button
            className="ghost-button"
            type="button"
            aria-expanded={areFiltersOpen}
            aria-controls="request-filters"
            onClick={() => setAreFiltersOpen((current) => !current)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            {labels.filter}
            {activeFilters ? <span className="requests-toolbar__count">{activeFilters}</span> : null}
          </button>
        </div>

        {areFiltersOpen ? (
          <RequestFilters
            filters={filters}
            statuses={requestStatuses}
            catalogs={catalogs}
            labels={labels}
            onChange={updateFilter}
            onReset={resetFilters}
          />
        ) : null}
      </div>

      {!requestsLoaded ? (
        <section className="panel">
          <PageSkeleton variant="list" rows={4} label={t("common.loading")} />
        </section>
      ) : selected ? (
        <div className="requests-split">
          <section className="panel requests-split__list">
            {requests.length ? (
              <RequestList
                items={requests}
                selectedId={selected.id}
                showAuthor={!canCreate}
                labels={labels}
                onSelect={openRequest}
              />
            ) : (
              emptyList
            )}
            <Pagination page={shownPage} pageSize={PAGE_SIZE} total={total} onChange={changePage} />
          </section>
          <RequestDetail
            key={selected.id}
            item={selected}
            user={user}
            labels={labels}
            typeFields={requestTypeFields}
            directorRoutes={directorRoutes}
            actions={cardActions}
            onBack={closeRequest}
          >
            {editingRequestId === selected.id && editForm ? (
              <RequestEditForm
                item={selected}
                form={editForm}
                errors={editFieldErrors}
                error={editError}
                catalogs={catalogs}
                labels={labels}
                onChange={updateEditField}
                onSubmit={(event) => saveEditedRequest(event, selected)}
                onCancel={cancelEditRequest}
              />
            ) : null}
          </RequestDetail>
        </div>
      ) : (
        <section className="panel">{emptyList}</section>
      )}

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
