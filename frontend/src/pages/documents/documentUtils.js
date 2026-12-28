import { getLocale } from "../../utils/localization";

export const DEFAULT_CATEGORY = "statements";
// Value of the "category" URL parameter that lists every document regardless of its folder.
export const ALL_CATEGORIES = "all";
export const STATUS_FILTERS = ["all", "approved", "pending", "returned"];
const APPROVED_STATUS_VALUES = ["approved", "approved_by_director", "accepted", "бекитилди", "одобрено", "директор кол койду"];
const PENDING_STATUS_VALUES = ["pending", "waiting", "review", "sent", "read", "күт", "кароодо", "карап жатат", "на рассмотрении"];
const RETURNED_STATUS_VALUES = ["returned", "rejected", "кайтарылды", "четке кагылды", "возвращено", "отклонено"];

export function formatDate(value) {
  if (!value) {
    return "";
  }

  return new Intl.DateTimeFormat(getLocale(), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

function normalizeStatusText(value) {
  return String(value || "").trim().toLowerCase();
}

function includesStatusValue(status, values) {
  return values.some((value) => status.includes(value));
}

export function getDocumentStatusGroup(document) {
  const status = normalizeStatusText(
    document.status || document.approvalStatus || document.state || document.requestStatus || document.officialStatus
  );

  if (includesStatusValue(status, RETURNED_STATUS_VALUES)) {
    return "returned";
  }

  if (includesStatusValue(status, APPROVED_STATUS_VALUES)) {
    return "approved";
  }

  if (includesStatusValue(status, PENDING_STATUS_VALUES)) {
    return "pending";
  }

  const assignmentStatuses = (document.assignments || []).map((assignment) => normalizeStatusText(assignment.status));
  if (assignmentStatuses.some((assignmentStatus) => ["sent", "read"].includes(assignmentStatus))) {
    return "pending";
  }

  if (document.isOfficial || document.generatedOnLetterhead || document.sourceRequestId) {
    return "approved";
  }

  return "";
}

function getOfficialPdf(document) {
  if (typeof document.officialPdf === "string") {
    return { filePath: document.officialPdf };
  }

  // A signed request already has its letter as the official PDF.
  if (document.sourceRequestId && document.officialDocument?.filePath) {
    return document.officialDocument;
  }

  if (document.officialPdf?.filePath || document.officialPdf?.downloadPath || document.officialPdf?.fileName) {
    return document.officialPdf;
  }

  return null;
}

function getPdfFileName(officialPdf) {
  const pathValue = officialPdf?.downloadPath || officialPdf?.filePath || officialPdf?.fileName || "";
  return String(pathValue).split("/").filter(Boolean).pop() || "";
}

export function getOfficialPdfApiPath(document) {
  const officialPdf = getOfficialPdf(document);
  const fileName = getPdfFileName(officialPdf);
  if (!fileName) {
    return "";
  }

  return `/api/files/${encodeURIComponent(fileName)}`;
}

export function getOfficialPdfDownloadName(document) {
  const baseName = String(document.documentNumber || document.title || document.fileName || "official-document")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .trim();
  return `${baseName || "official-document"}.pdf`;
}

export function hasOfficialPdf(document) {
  return Boolean(getOfficialPdfApiPath(document));
}

export function getAssignmentStatusLabel(status, labels) {
  if (status === "completed") {
    return labels.statusCompleted;
  }
  if (status === "read") {
    return labels.statusRead;
  }
  return labels.statusSent;
}

/** The tag colour of a task's status. */
export function getAssignmentStatusTone(status) {
  if (status === "completed") {
    return "tag--green";
  }
  return status === "read" ? "tag--blue" : "tag--orange";
}

/** A task for review is done once it is read, a task for execution once it is completed. */
export function isAssignmentOpen(assignment) {
  return assignment.status !== "completed" && !(assignment.assignmentType === "review" && assignment.status === "read");
}
