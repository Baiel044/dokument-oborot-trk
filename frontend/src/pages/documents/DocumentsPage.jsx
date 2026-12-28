import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Pagination } from "../../components/ui/Pagination";
import { EmptyState } from "../../components/ui/EmptyState";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { api } from "../../services/api";
import { translateDocumentCategory } from "../../utils/localization";
import { DocumentDetailsModal } from "./DocumentDetailsModal";
import { DocumentsTabs } from "./DocumentsTabs";
import { DocumentFolders } from "./DocumentFolders";
import { DocumentStatusIcon } from "./DocumentIcons";
import { DocumentRow } from "./DocumentRow";
import { IncomingAssignments } from "./IncomingAssignments";
import { DOCUMENT_LABELS } from "./documentLabels";
import {
  ALL_CATEGORIES,
  DEFAULT_CATEGORY,
  STATUS_FILTERS,
  formatDate,
  getDocumentStatusGroup,
  getOfficialPdfApiPath,
  getOfficialPdfDownloadName,
  hasOfficialPdf,
  isAssignmentOpen,
} from "./documentUtils";

const PAGE_SIZE = 20;
const RECENT_COUNT = 5;

export function DocumentsPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetDocumentId = searchParams.get("document") || "";
  const openCategory = searchParams.get("category") || "";
  const openFolder = openCategory === ALL_CATEGORIES ? "" : openCategory;
  const canManageDocuments = ["DIRECTOR", "ADMIN"].includes(user.roleCode);

  const labels = DOCUMENT_LABELS[language] || DOCUMENT_LABELS.ky;

  const [documents, setDocuments] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [letterheadTemplate, setLetterheadTemplate] = useState(null);
  const [templateFile, setTemplateFile] = useState(null);
  const [templateMessage, setTemplateMessage] = useState("");
  const [error, setError] = useState("");
  const [assignmentForms, setAssignmentForms] = useState({});
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [showTemplatePanel, setShowTemplatePanel] = useState(false);
  const [activeStatusFilter, setActiveStatusFilter] = useState(() => {
    const status = searchParams.get("status");
    return ["draft", "submitted", "pending", "approved", "returned", "rejected", "completed"].includes(status)
      ? status
      : "all";
  });
  const [pdfLoadingId, setPdfLoadingId] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [form, setForm] = useState({
    title: "",
    category: DEFAULT_CATEGORY,
    description: "",
    file: null,
  });

  useEffect(() => {
    loadPage();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [openCategory, activeStatusFilter, searchTerm]);

  useEffect(() => {
    if (!targetDocumentId) {
      return;
    }

    const targetDocument = documents.find((item) => item.id === targetDocumentId);
    if (targetDocument) {
      setSelectedDocument(targetDocument);
    }
  }, [documents, targetDocumentId]);

  async function loadPage() {
    setDocumentsLoading(true);
    setError("");

    const requests = [
      api.get("/api/documents"),
      api.get("/api/meta/catalogs"),
    ];

    if (canManageDocuments) {
      requests.push(api.get("/api/users/directory"));
      requests.push(api.get("/api/documents/letterhead-template"));
    }

    try {
      const [documentsData, catalogs, usersData, templateData] = await Promise.all(requests);
      setDocuments(documentsData.documents || []);
      setCategories(catalogs.documentCategories || []);
      setUsers(usersData?.users || []);
      setLetterheadTemplate(templateData?.template || null);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setDocumentsLoading(false);
    }
  }

  function resetForm() {
    setForm({
      title: "",
      category: DEFAULT_CATEGORY,
      description: "",
      file: null,
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      const payload = new FormData();
      payload.append("title", form.title);
      payload.append("category", form.category);
      payload.append("description", form.description);
      if (form.file) {
        payload.append("file", form.file);
      }

      await api.post("/api/documents", payload);
      resetForm();
      setShowUploadPanel(false);
      toast.success(t("toast.documentCreated"));
      loadPage();
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function handleGenerateLetterhead() {
    setError("");

    if (!form.title.trim()) {
      setError(labels.titleRequired);
      return;
    }

    try {
      await api.post("/api/documents/generate-letterhead", {
        title: form.title,
        category: form.category,
        description: form.description,
      });
      resetForm();
      setShowUploadPanel(false);
      toast.success(t("toast.documentCreated"));
      loadPage();
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function handleTemplateUpload(event) {
    event.preventDefault();
    setError("");
    setTemplateMessage("");

    if (!templateFile) {
      setError(labels.templateMissing);
      return;
    }

    try {
      const payload = new FormData();
      payload.append("template", templateFile);
      const data = await api.post("/api/documents/letterhead-template", payload);
      setLetterheadTemplate(data.template);
      setTemplateFile(null);
      setTemplateMessage(labels.templateSuccess);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function openLetterheadTemplate() {
    setError("");
    setTemplateMessage("");

    try {
      const blob = await api.download("/api/documents/letterhead-template/file");
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (submitError) {
      setError(submitError.message || labels.templateOpenError);
    }
  }

  function getAssignmentForm(documentId) {
    return assignmentForms[documentId] || {
      recipientId: "",
      assignmentType: "execution",
      comment: "",
      dueDate: "",
    };
  }

  function updateAssignmentForm(documentId, field, value) {
    const current = getAssignmentForm(documentId);
    setAssignmentForms((forms) => ({
      ...forms,
      [documentId]: {
        ...current,
        [field]: value,
      },
    }));
  }

  async function assignDocument(documentId) {
    const assignmentForm = getAssignmentForm(documentId);
    setError("");

    try {
      await api.post(`/api/documents/${documentId}/assign`, assignmentForm);
      setAssignmentForms((forms) => ({
        ...forms,
        [documentId]: {
          recipientId: "",
          assignmentType: "execution",
          comment: "",
          dueDate: "",
        },
      }));
      toast.success(labels.assignmentSuccess);
      loadPage();
      window.dispatchEvent(new Event("app:badges-refresh"));
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function updateAssignmentStatus(documentId, assignmentId, status) {
    setError("");

    try {
      await api.put(`/api/documents/${documentId}/assignments/${assignmentId}/status`, { status });
      toast.success(labels.assignmentUpdated);
      loadPage();
      window.dispatchEvent(new Event("app:badges-refresh"));
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  function canDeleteDocument(document) {
    return document.uploadedBy === user.id || ["ADMIN", "DIRECTOR"].includes(user.roleCode);
  }

  function openDocumentDetails(document) {
    setSelectedDocument(document);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("document", document.id);
    setSearchParams(nextParams);
  }

  function closeDocumentDetails() {
    setSelectedDocument(null);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("document");
    setSearchParams(nextParams);
  }

  function openDocumentCategory(category) {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("category", category);
    setSearchParams(nextParams);
  }

  function showFolders() {
    setSearchTerm("");
    setActiveStatusFilter("all");
    setSearchParams({});
  }

  function toggleUploadPanel() {
    if (!showUploadPanel && categories.includes(openFolder)) {
      setForm((current) => ({ ...current, category: openFolder }));
    }
    setShowUploadPanel((value) => !value);
  }

  function replaceDocument(updatedDocument) {
    // The list groups documents by the category the list endpoint returned, so it must not change here.
    setDocuments((currentDocuments) =>
      currentDocuments.map((item) =>
        item.id === updatedDocument.id ? { ...updatedDocument, category: item.category } : item
      )
    );
    setSelectedDocument((currentDocument) =>
      currentDocument?.id === updatedDocument.id
        ? { ...updatedDocument, category: currentDocument.category }
        : currentDocument
    );
  }

  async function confirmDeleteDocument() {
    if (!deleteCandidate) {
      return;
    }

    const document = deleteCandidate;
    setError("");

    try {
      await api.delete(`/api/documents/${document.id}`);
      setDocuments((currentDocuments) => currentDocuments.filter((item) => item.id !== document.id));
      if (selectedDocument?.id === document.id) {
        closeDocumentDetails();
      }
      setDeleteCandidate(null);
      toast.success(labels.documentDeleted);
    } catch (submitError) {
      setError(submitError.message || labels.deleteError);
    }
  }

  async function openDocumentFile(filePath) {
    setError("");

    try {
      await api.openFile(filePath);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  function canGenerateOfficialPdf(document) {
    // The server allows only the director or an administrator to issue an official PDF.
    return canManageDocuments && !hasOfficialPdf(document) && getDocumentStatusGroup(document) === "approved";
  }

  // The server regenerates PDFs made with an outdated layout and returns the current file.
  async function getCurrentOfficialPdfPath(document) {
    const data = await api.post(`/api/documents/${document.id}/generate-pdf`, {});
    if (data.document) {
      replaceDocument(data.document);
    }
    return getOfficialPdfApiPath(data.document || document);
  }

  async function openOfficialPdf(document) {
    if (!getOfficialPdfApiPath(document)) {
      return;
    }

    setPdfError("");
    setPdfLoadingId(`${document.id}:open`);

    try {
      const path = await getCurrentOfficialPdfPath(document);
      const blob = await api.download(path);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (submitError) {
      setPdfError(submitError.message || labels.pdfLoadError);
    } finally {
      setPdfLoadingId("");
    }
  }

  async function downloadOfficialPdf(document) {
    if (!getOfficialPdfApiPath(document)) {
      return;
    }

    setPdfError("");
    setPdfLoadingId(`${document.id}:download`);

    try {
      const path = await getCurrentOfficialPdfPath(document);
      const blob = await api.download(path);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = getOfficialPdfDownloadName(document);
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (submitError) {
      setPdfError(submitError.message || labels.pdfLoadError);
    } finally {
      setPdfLoadingId("");
    }
  }

  async function generateOfficialPdf(document) {
    setPdfError("");
    setPdfLoadingId(`${document.id}:generate`);

    try {
      const data = await api.post(`/api/documents/${document.id}/generate-pdf`, {});
      replaceDocument(data.document);
      toast.success(labels.pdfReady);
    } catch (submitError) {
      setPdfError(submitError.message || labels.pdfGenerateError);
    } finally {
      setPdfLoadingId("");
    }
  }

  const folderDocuments = openFolder ? documents.filter((document) => document.category === openFolder) : documents;
  // Documents with a category missing from the catalog still get a folder of their own.
  const folderCategories = [...new Set([...categories, ...documents.map((document) => document.category)])];
  const folders = folderCategories.map((category) => ({
    category,
    count: documents.filter((document) => document.category === category).length,
  }));

  const statusCards = STATUS_FILTERS.map((filter) => {
    const count =
      filter === "all"
        ? folderDocuments.length
        : folderDocuments.filter((document) => getDocumentStatusGroup(document) === filter).length;
    const labelsByFilter = {
      all: labels.statAll,
      approved: labels.statApproved,
      pending: labels.statPending,
      returned: labels.statReturned,
    };

    return {
      filter,
      count,
      label: labelsByFilter[filter],
    };
  });

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const showFolderGrid = !openCategory && activeStatusFilter === "all" && !normalizedSearch;
  const listTitle = openFolder
    ? translateDocumentCategory(openFolder, language)
    : openCategory === ALL_CATEGORIES
      ? labels.allDocuments
      : labels.foundDocuments;
  const filteredDocuments = folderDocuments.filter((document) => {
    if (activeStatusFilter !== "all" && getDocumentStatusGroup(document) !== activeStatusFilter) {
      return false;
    }
    if (!normalizedSearch) {
      return true;
    }
    return [document.documentNumber, document.title, document.fileName, document.description, document.uploadedByName]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(normalizedSearch));
  });
  // Deleting the last document of the last page moves back one page.
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredDocuments.length / PAGE_SIZE)));
  const firstIndex = (currentPage - 1) * PAGE_SIZE;

  function chooseStatusFilter(status) {
    setActiveStatusFilter(status);
  }

  const pdf = {
    loadingId: pdfLoadingId,
    canGenerate: canGenerateOfficialPdf,
    open: openOfficialPdf,
    download: downloadOfficialPdf,
    generate: generateOfficialPdf,
  };

  const incomingAssignments = documents.flatMap((document) =>
    (document.assignments || [])
      .filter((assignment) => assignment.recipientId === user.id)
      .map((assignment) => ({ ...assignment, document }))
  );

  // Tasks still to be done stand above the folders, finished ones below them.
  const hasOpenAssignments = !canManageDocuments && incomingAssignments.some(isAssignmentOpen);
  const incomingPanel = canManageDocuments ? null : (
    <IncomingAssignments
      assignments={incomingAssignments}
      labels={labels}
      pdf={pdf}
      onOpenFile={openDocumentFile}
      onUpdateStatus={updateAssignmentStatus}
    />
  );
  const recentDocuments = [...documents]
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, RECENT_COUNT);

  function renderRows(items, { firstIndex = 0, compact = false } = {}) {
    return (
      <>
        <div className="documents-table__head">
          <span>{labels.no}</span>
          <span>{labels.name}</span>
          <span>{labels.category}</span>
          <span>{labels.mark}</span>
          <span>{labels.date}</span>
          <span>{labels.action}</span>
        </div>
        {items.map((item, index) => (
          <DocumentRow
            key={item.id}
            item={item}
            index={firstIndex + index}
            compact={compact}
            highlighted={targetDocumentId === item.id}
            labels={labels}
            pdf={pdf}
            users={users}
            canManage={canManageDocuments}
            canDelete={canDeleteDocument(item)}
            assignmentForm={getAssignmentForm(item.id)}
            onAssignmentChange={(field, value) => updateAssignmentForm(item.id, field, value)}
            onAssign={() => assignDocument(item.id)}
            onOpen={() => openDocumentDetails(item)}
            onOpenFile={openDocumentFile}
            onDelete={() => setDeleteCandidate(item)}
          />
        ))}
      </>
    );
  }

  return (
    <div className="documents-model">
      <section className="documents-model__header">
        <h1>{labels.title}</h1>
        <div className="documents-model__actions">
          {canManageDocuments ? (
            <button className="ghost-button" type="button" onClick={() => setShowTemplatePanel((value) => !value)}>
              {labels.templatePanel}
            </button>
          ) : null}
          <button className="primary-button" type="button" onClick={toggleUploadPanel}>
            + {labels.newDocument}
          </button>
        </div>
      </section>
      <DocumentsTabs active="types" />

      {showUploadPanel ? (
        <form className="panel documents-model__form" onSubmit={handleSubmit}>
          <div className="panel__header">
            <h3>{labels.uploadPanel}</h3>
          </div>
          <div className="grid-form">
            <label>
              {t("documents.title")}
              <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
            </label>
            <label>
              {t("documents.category")}
              <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {translateDocumentCategory(category, language)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid-form__full">
              {t("documents.description")}
              <textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </label>
            <label className="grid-form__full">
              {t("documents.file")}
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(event) => setForm({ ...form, file: event.target.files?.[0] || null })}
              />
              <span>{labels.supportedFormats}</span>
            </label>
          </div>
          {error ? <p className="form-error">{error}</p> : null}
          <p className="muted-text">{labels.letterheadHint}</p>
          <div className="inline-actions">
            <button className="primary-button" type="submit">
              {labels.uploadFile}
            </button>
            <button className="ghost-button" type="button" onClick={handleGenerateLetterhead}>
              {labels.generateLetterhead}
            </button>
          </div>
        </form>
      ) : null}

      {canManageDocuments && showTemplatePanel ? (
        <form className="panel documents-model__form" onSubmit={handleTemplateUpload}>
          <div className="panel__header">
            <div>
              <h3>{labels.templatePanel}</h3>
              <p className="muted-text">
                {labels.templateCurrent}:{" "}
                {letterheadTemplate?.exists
                  ? `${letterheadTemplate.fileName} · ${labels.templateUpdatedAt}: ${formatDate(
                      letterheadTemplate.updatedAt)}`
                  : labels.templateMissing}
              </p>
            </div>
            <span className={`tag ${letterheadTemplate?.exists ? "tag--green" : "tag--orange"}`}>
              {letterheadTemplate?.exists ? labels.officialBlank : labels.templateMissing}
            </span>
          </div>
          <div className="grid-form">
            <label className="grid-form__full">
              {labels.templateFile}
              <input type="file" accept=".pdf,application/pdf" onChange={(event) => setTemplateFile(event.target.files?.[0] || null)} />
            </label>
          </div>
          <div className="inline-actions">
            <button className="primary-button" type="submit">
              {labels.templateUpload}
            </button>
            {letterheadTemplate?.exists ? (
              <button className="ghost-button" type="button" onClick={openLetterheadTemplate}>
                {labels.templateOpen}
              </button>
            ) : null}
          </div>
          {templateMessage ? <p className="form-success">{templateMessage}</p> : null}
        </form>
      ) : null}

      {hasOpenAssignments ? incomingPanel : null}

      <section className="panel documents-model__table-card">
        <div className="documents-status-grid">
          {statusCards.map((card) => (
            <button
              className={`documents-status-card documents-status-card--${card.filter} ${
                activeStatusFilter === card.filter ? "documents-status-card--active" : ""
              }`}
              type="button"
              key={card.filter}
              onClick={() => chooseStatusFilter(card.filter)}
              aria-pressed={activeStatusFilter === card.filter}
            >
              <span className="documents-status-card__icon" aria-hidden="true">
                <DocumentStatusIcon type={card.filter} />
              </span>
              <span className="documents-status-card__content">
                <strong>{card.count}</strong>
                <span>{card.label}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="documents-model__filters">
          <label className="documents-model__search">
            <input
              value={searchTerm}
              placeholder={labels.search}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </label>
        </div>

        {showFolderGrid || documentsLoading ? null : (
          <div className="documents-list-heading">
            <button className="ghost-button" type="button" onClick={showFolders}>
              <ArrowLeft size={16} aria-hidden="true" />
              {labels.backToFolders}
            </button>
            <h2>{listTitle}</h2>
          </div>
        )}

        {documentsLoading ? (
          <PageSkeleton variant="table" rows={6} label={t("common.loading")} />
        ) : showFolderGrid ? (
          <>
            <DocumentFolders folders={folders} total={documents.length} onOpen={openDocumentCategory} />
            {recentDocuments.length ? (
              <div className="documents-recent">
                <div className="documents-list-heading">
                  <h2>{labels.recentDocuments}</h2>
                  <button className="ghost-button" type="button" onClick={() => openDocumentCategory(ALL_CATEGORIES)}>
                    {labels.allDocuments}
                  </button>
                </div>
                <div className="documents-table">{renderRows(recentDocuments, { compact: true })}</div>
              </div>
            ) : null}
          </>
        ) : filteredDocuments.length ? (
          <div className="documents-table">
            {renderRows(filteredDocuments.slice(firstIndex, firstIndex + PAGE_SIZE), { firstIndex })}
            <Pagination page={currentPage} pageSize={PAGE_SIZE} total={filteredDocuments.length} onChange={setPage} />
          </div>
        ) : (
          <EmptyState title={t("documents.noDocuments")} text={t("documents.noDocumentsText")} />
        )}

        {pdfError ? <p className="form-error">{pdfError}</p> : null}
      </section>

      {hasOpenAssignments ? null : incomingPanel}

      {selectedDocument ? (
        <DocumentDetailsModal
          document={selectedDocument}
          labels={labels}
          pdf={pdf}
          onClose={closeDocumentDetails}
          onOpenFile={openDocumentFile}
        />
      ) : null}

      {deleteCandidate ? (
        <div className="document-modal-backdrop" role="presentation" onClick={() => setDeleteCandidate(null)}>
          <section
            className="document-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="document-delete-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="document-delete-title">{labels.confirmDelete}</h2>
            <p>{labels.deleteQuestion}</p>
            <small>{labels.deleteWarning}</small>
            <div className="document-confirm-modal__actions">
              <button className="ghost-button" type="button" onClick={() => setDeleteCandidate(null)}>
                {labels.cancelDelete}
              </button>
              <button className="danger-button" type="button" onClick={confirmDeleteDocument}>
                {labels.confirmDeleteAction}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
