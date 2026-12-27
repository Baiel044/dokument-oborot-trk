const path = require("path");

const { createId } = require("../data/store");
const { DOCUMENT_CATEGORIES, normalizeDocumentCategory } = require("./catalogs");
const { assignmentDeadlineState, collegeDate } = require("./deadlines");

const DOCUMENT_API_STATUSES = ["draft", "submitted", "pending", "approved", "returned", "rejected", "completed"];
const DEFAULT_DOCUMENT_STATUS = "draft";
const INITIAL_DOCUMENT_STATUSES = ["draft", "submitted"];
const DOCUMENT_STATUS_TRANSITIONS = {
  draft: ["submitted"],
  submitted: ["pending"],
  pending: ["approved", "returned", "rejected"],
  returned: ["submitted"],
  approved: ["completed"],
};
const DOCUMENT_STATUS_ACTIONS = {
  draft: "created",
  submitted: "submitted",
  pending: "sent_to_review",
  approved: "approved",
  returned: "returned",
  rejected: "rejected",
  completed: "completed",
};

function normalizeDocumentStatus(status) {
  const normalized = String(status || "").trim().toLowerCase();
  return DOCUMENT_API_STATUSES.includes(normalized) ? normalized : "";
}

function getDocumentStatus(document) {
  const normalized = normalizeDocumentStatus(document.status);
  if (normalized) {
    return normalized;
  }

  const assignments = Array.isArray(document.assignments) ? document.assignments : [];
  if (assignments.some((assignment) => assignment.status === "completed")) {
    return "completed";
  }

  if (document.isOfficial || document.generatedOnLetterhead || document.sourceRequestId) {
    return "approved";
  }

  return DEFAULT_DOCUMENT_STATUS;
}

function getDocumentRecipientRole(status) {
  if (status === "submitted" || status === "pending") {
    return "DIRECTOR";
  }

  if (status === "returned") {
    return "TEACHER";
  }

  return null;
}

function decorateDocument(document, users) {
  const uploader = users.find((user) => user.id === document.uploadedBy);
  const signer = users.find((user) => user.id === document.approvedBy);
  const isOfficial = Boolean(document.isOfficial || document.sourceRequestId);
  const today = collegeDate();
  const assignments = Array.isArray(document.assignments) ? document.assignments : [];
  return {
    ...document,
    status: getDocumentStatus(document),
    fileName: document.fileName || document.officialDocument?.originalTitle || document.officialDocument?.fileName || path.basename(document.filePath || ""),
    isOfficial,
    authorName: uploader?.fullName || document.authorName || "",
    signedByName:
      document.digitalSignature?.signedBy ||
      document.directorSignature?.signedBy ||
      signer?.fullName ||
      "",
    uploadedByName: uploader?.fullName || "Белгисиз",
    routeHistory: Array.isArray(document.routeHistory) ? document.routeHistory : [],
    // A document is overdue while any of its tasks is past its due date and not done.
    overdue: assignments.some((assignment) => assignmentDeadlineState(assignment, today) === "overdue"),
    assignments: assignments.map(({ reminders, ...assignment }) => {
      const recipient = users.find((user) => user.id === assignment.recipientId);
      const sender = users.find((user) => user.id === assignment.senderId);
      return {
        ...assignment,
        dueDate: assignment.dueDate || "",
        deadlineState: assignmentDeadlineState(assignment, today),
        recipientName: recipient?.fullName || "Белгисиз",
        senderName: sender?.fullName || "Белгисиз",
      };
    }),
  };
}

function canViewDocument(user, document) {
  if (["ADMIN", "DIRECTOR"].includes(user.roleCode)) {
    return true;
  }

  if (document.uploadedBy === user.id) {
    return true;
  }

  if (document.currentRecipientRole === user.roleCode) {
    return true;
  }

  if (document.assignedRoleCode === user.roleCode || document.assignedToRole === user.roleCode) {
    return true;
  }

  if (document.departmentId && document.departmentId === user.departmentId) {
    return true;
  }

  const assignments = Array.isArray(document.assignments) ? document.assignments : [];
  return assignments.some((assignment) => assignment.recipientId === user.id || assignment.senderId === user.id);
}

/** Ids of the user's own requests: the official document of a signed one belongs to its author too. */
function getOwnRequestIds(db, user) {
  return new Set((db.requests || []).filter((request) => request.userId === user.id).map((request) => request.id));
}

/**
 * The document as this user may see it, or null when they may not.
 * The author of a signed request sees its official document, but not the tasks the leadership gave on it.
 */
function getVisibleDocument(user, document, ownRequestIds) {
  if (canViewDocument(user, document)) {
    return document;
  }
  return document.sourceRequestId && ownRequestIds.has(document.sourceRequestId) ? { ...document, assignments: [] } : null;
}

function isDocumentAssignmentParticipant(user, document) {
  const assignments = Array.isArray(document.assignments) ? document.assignments : [];
  return assignments.some((assignment) => assignment.recipientId === user.id || assignment.senderId === user.id);
}

function canChangeDocumentStatus(user, document, nextStatus) {
  if (user.roleCode === "ADMIN") {
    return true;
  }

  if (nextStatus === "submitted") {
    return document.uploadedBy === user.id;
  }

  if (nextStatus === "pending") {
    return user.roleCode === "DIRECTOR";
  }

  if (["approved", "returned", "rejected"].includes(nextStatus)) {
    return user.roleCode === "DIRECTOR";
  }

  if (nextStatus === "completed") {
    return user.roleCode === "DIRECTOR" || document.uploadedBy === user.id || isDocumentAssignmentParticipant(user, document);
  }

  return false;
}

function canAttachDocumentFile(user, document) {
  return ["ADMIN", "DIRECTOR"].includes(user.roleCode) || document.uploadedBy === user.id;
}

function buildDocumentRouteStep({ user, status, action, comment, createdAt }) {
  return {
    id: createId("route"),
    status,
    action,
    userId: user.id,
    userName: user.fullName,
    userRole: user.roleCode,
    comment: comment || "",
    createdAt,
  };
}

function appendDocumentRouteHistory(document, step) {
  document.routeHistory = Array.isArray(document.routeHistory) ? document.routeHistory : [];
  document.routeHistory.push(step);
}

function getDirectorUserIds(db, excludedUserId) {
  return db.users
    .filter((user) => user.status === "active" && ["DIRECTOR", "ADMIN"].includes(user.roleCode) && user.id !== excludedUserId)
    .map((user) => user.id);
}

const DOCUMENT_STATUS_LABELS = {
  draft: "Долбоор",
  submitted: "Жөнөтүлдү",
  pending: "Каралууда",
  approved: "Бекитилди",
  returned: "Кайтарылды",
  rejected: "Четке кагылды",
  completed: "Аткарылды",
};
const DOCUMENT_STATUS_NOTIFICATION_TITLES = {
  approved: "Документ бекитилди",
  returned: "Документ кайтарылды",
  rejected: "Документ четке кагылды",
};

function addDocumentNotifications(db, req, document, status, oldStatus, createdAt) {
  const targetPath = `/documents?document=${encodeURIComponent(document.id)}`;
  const documentTitle = document.title || document.fileName || document.documentNumber || "document";
  const actorName = req.user.fullName || req.user.username || req.user.id;
  const targets = new Set();
  let title = "";
  let text = "";

  if (status === "submitted" || status === "pending") {
    getDirectorUserIds(db, req.user.id).forEach((userId) => targets.add(userId));
    title = "Документ кароого жөнөтүлдү";
    text = `${actorName} "${documentTitle}" документин кароого жөнөттү.`;
  } else if (["approved", "returned", "rejected"].includes(status)) {
    if (document.uploadedBy && document.uploadedBy !== req.user.id) {
      targets.add(document.uploadedBy);
    }
    title = DOCUMENT_STATUS_NOTIFICATION_TITLES[status];
    text = `"${documentTitle}" документинин статусу: ${DOCUMENT_STATUS_LABELS[oldStatus] || oldStatus} → ${
      DOCUMENT_STATUS_LABELS[status] || status
    }.`;
  } else if (status === "completed") {
    if (document.uploadedBy && document.uploadedBy !== req.user.id) {
      targets.add(document.uploadedBy);
    }
    getDirectorUserIds(db, req.user.id).forEach((userId) => targets.add(userId));
    title = "Документ аткарылды";
    text = `"${documentTitle}" документин ${actorName} аткарды.`;
  }

  targets.forEach((userId) => {
    db.notifications.unshift({
      id: createId("notif"),
      userId,
      title,
      text,
      targetPath,
      isRead: false,
      createdAt,
    });
  });
}

function parseInitialDocumentStatus(value) {
  const status = normalizeDocumentStatus(value) || DEFAULT_DOCUMENT_STATUS;
  return INITIAL_DOCUMENT_STATUSES.includes(status) ? status : "";
}

function addInitialDocumentHistory(document, user, status, comment, createdAt) {
  document.routeHistory = [
    buildDocumentRouteStep({
      user,
      status: DEFAULT_DOCUMENT_STATUS,
      action: "created",
      comment,
      createdAt,
    }),
  ];

  if (status !== DEFAULT_DOCUMENT_STATUS) {
    appendDocumentRouteHistory(
      document,
      buildDocumentRouteStep({
        user,
        status,
        action: DOCUMENT_STATUS_ACTIONS[status],
        comment,
        createdAt,
      })
    );
  }
}

function getEffectiveDocumentCategory(document) {
  const normalizedCategory = normalizeDocumentCategory(document.category);
  if (DOCUMENT_CATEGORIES.includes(normalizedCategory)) {
    return normalizedCategory;
  }

  if (document.sourceRequestId || document.isOfficial) {
    return "statements";
  }

  return document.category || "statements";
}

module.exports = {
  DEFAULT_DOCUMENT_STATUS,
  DOCUMENT_STATUS_ACTIONS,
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_STATUS_TRANSITIONS,
  addDocumentNotifications,
  addInitialDocumentHistory,
  appendDocumentRouteHistory,
  buildDocumentRouteStep,
  canAttachDocumentFile,
  canChangeDocumentStatus,
  getOwnRequestIds,
  getVisibleDocument,
  decorateDocument,
  getDocumentRecipientRole,
  getDocumentStatus,
  getEffectiveDocumentCategory,
  normalizeDocumentStatus,
  parseInitialDocumentStatus,
};
