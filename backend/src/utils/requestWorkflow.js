const { createId } = require("../data/store");
const { getRoleTitle, normalizeRequestStatus } = require("./catalogs");
const { requestDeadlineState } = require("./deadlines");
const { getOrCreateDocumentNumber } = require("./documentNumbering");
const { amountInWords, amountWithWords } = require("./numberWords");

const STATUS_DRAFT = "Долбоор";
const STATUS_DIRECTOR_REVIEW = "Директор карап жатат";
const STATUS_DIRECTOR_SIGNED = "Директор кол койду";
const STATUS_TO_ACADEMIC_OFFICE = "Окуу бөлүмүнө жөнөтүлдү";
const STATUS_TO_HR = "Кадрлар бөлүмүнө жөнөтүлдү";
const STATUS_TO_ACCOUNTING = "Бухгалтерияга жөнөтүлдү";
const STATUS_RETURNED = "Окутуучуга кайтарылды";
const STATUS_REJECTED = "Четке кагылды";
const STATUS_COMPLETED = "Аткарылды";

function normalizeRequest(request, users) {
  const normalizedStatus = normalizeRequestStatus(request.status || STATUS_DIRECTOR_REVIEW);
  const currentRecipientRole =
    request.currentRecipientRole ||
    (normalizedStatus === STATUS_TO_ACADEMIC_OFFICE
      ? "ACADEMIC_OFFICE"
      : normalizedStatus === STATUS_TO_HR
      ? "HR"
      : normalizedStatus === STATUS_TO_ACCOUNTING
        ? "ACCOUNTANT"
        : normalizedStatus === STATUS_COMPLETED || normalizedStatus === STATUS_REJECTED
          ? null
        : normalizedStatus === STATUS_RETURNED || normalizedStatus === STATUS_DRAFT
          ? "TEACHER"
          : "DIRECTOR");

  const currentRecipientUser =
    currentRecipientRole === "TEACHER"
      ? users.find((user) => user.id === request.userId)
      : users.find((user) => user.roleCode === currentRecipientRole);

  return {
    ...request,
    status: normalizedStatus,
    type: request.type || "Окутуучунун кайрылуусу",
    documentTitle: request.documentTitle || request.type || "Кызматтык кайрылуу",
    initialRecipientRole: request.initialRecipientRole || "DIRECTOR",
    currentRecipientRole,
    currentRecipientTitle: currentRecipientRole ? getRoleTitle(currentRecipientRole) : null,
    currentRecipientUserId: currentRecipientUser?.id || null,
    directorSignature: request.directorSignature || null,
    officialDocument: request.officialDocument || null,
    isOfficial: Boolean(request.isOfficial || request.officialDocument),
    attachment: request.attachment || null,
    amount: typeof request.amount === "number" ? request.amount : null,
    amountInWords: typeof request.amount === "number" ? amountInWords(request.amount) : "",
    amountText: typeof request.amount === "number" ? amountWithWords(request.amount) : "",
    items: Array.isArray(request.items) ? request.items : [],
    destination: request.destination || "",
    purpose: request.purpose || "",
    studentGroup: request.studentGroup || "",
    studentName: request.studentName || "",
    studentReason: request.studentReason || "",
    students: Array.isArray(request.students) ? request.students : [],
    eventDate: request.eventDate || "",
    routeHistory: Array.isArray(request.routeHistory)
      ? request.routeHistory.map((step) => ({
          ...step,
          status: normalizeRequestStatus(step.status),
          actorRoleTitle: getRoleTitle(step.actorRoleCode),
          targetRoleTitle: getRoleTitle(step.targetRoleCode),
        }))
      : [],
  };
}

function decorateRequest(request, users) {
  const { reminders, ...normalizedRequest } = normalizeRequest(request, users);
  const author = users.find((user) => user.id === normalizedRequest.userId);

  return {
    ...normalizedRequest,
    dueDate: normalizedRequest.dueDate || "",
    deadlineState: requestDeadlineState(normalizedRequest),
    authorName: author?.fullName || "Белгисиз",
    authorRoleCode: author?.roleCode || null,
    authorRoleTitle: author ? getRoleTitle(author.roleCode) : null,
  };
}

function textValue(value) {
  return String(value || "").toLowerCase();
}

function routeHistoryText(routeHistory) {
  return (routeHistory || [])
    .flatMap((step) => [
      step.actorName,
      step.actorRoleCode,
      step.actorRoleTitle,
      step.targetRoleCode,
      step.targetRoleTitle,
      step.status,
      step.comment,
      step.signatureName,
    ])
    .join(" ");
}

function matchesDateFilter(request, dateFrom, dateTo) {
  if (!dateFrom && !dateTo) {
    return true;
  }

  const requestTime = new Date(request.updatedAt || request.createdAt).getTime();
  if (Number.isNaN(requestTime)) {
    return false;
  }

  if (dateFrom) {
    const fromTime = new Date(`${dateFrom}T00:00:00`).getTime();
    if (!Number.isNaN(fromTime) && requestTime < fromTime) {
      return false;
    }
  }

  if (dateTo) {
    const toTime = new Date(`${dateTo}T23:59:59`).getTime();
    if (!Number.isNaN(toTime) && requestTime > toTime) {
      return false;
    }
  }

  return true;
}

function applyRequestFilters(requests, query) {
  const status = String(query.status || "").trim();
  const normalizedStatus = status ? normalizeRequestStatus(status) : "";
  const type = String(query.type || "").trim();
  const recipientRole = String(query.recipientRole || "").trim();
  const official = String(query.official || "").trim();
  const search = String(query.q || "").trim().toLowerCase();
  const dateFrom = String(query.dateFrom || "").trim();
  const dateTo = String(query.dateTo || "").trim();

  return requests.filter((request) => {
    if (normalizedStatus && request.status !== normalizedStatus) {
      return false;
    }

    if (type && request.type !== type) {
      return false;
    }

    if (recipientRole && request.currentRecipientRole !== recipientRole) {
      return false;
    }

    if (official === "true" && !request.isOfficial) {
      return false;
    }

    if (official === "false" && request.isOfficial) {
      return false;
    }

    if (!matchesDateFilter(request, dateFrom, dateTo)) {
      return false;
    }

    if (!search) {
      return true;
    }

    const searchableText = [
      request.documentTitle,
      request.type,
      request.reason,
      request.comment,
      request.destination,
      request.purpose,
      request.studentGroup,
      request.studentName,
      request.studentReason,
      ...(request.students || []),
      ...(request.items || []).map((item) => item.name),
      request.status,
      request.authorName,
      request.authorRoleTitle,
      request.currentRecipientRole,
      request.currentRecipientTitle,
      request.directorComment,
      request.completedComment,
      request.attachment?.fileName,
      request.officialDocument?.fileName,
      request.officialDocument?.originalTitle,
      routeHistoryText(request.routeHistory),
    ]
      .map(textValue)
      .join(" ");

    return searchableText.includes(search);
  });
}

const REQUEST_GROUPS = {
  [STATUS_DRAFT]: "draft",
  [STATUS_DIRECTOR_REVIEW]: "review",
  [STATUS_RETURNED]: "returned",
  [STATUS_REJECTED]: "rejected",
};

/** Tab of the request list; everything the director has signed, up to "completed", is one group. */
function requestGroup(request) {
  return REQUEST_GROUPS[request.status] || "signed";
}

function countRequestGroups(requests) {
  const counts = { all: requests.length, review: 0, signed: 0, returned: 0, draft: 0, rejected: 0 };
  requests.forEach((request) => {
    counts[requestGroup(request)] += 1;
  });
  return counts;
}

/** Newest first; the ones waiting for the director start with the closest deadline. */
function sortRequests(requests, group) {
  const changedAt = (request) => new Date(request.updatedAt || request.createdAt);
  return [...requests].sort((a, b) => {
    if (group === "review" && a.dueDate !== b.dueDate) {
      return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
    }
    return changedAt(b) - changedAt(a);
  });
}

const MAX_PAGE_SIZE = 100;

/**
 * Cuts one page out of the sorted list when the client asks for a page size ("limit").
 * "focus" is a request id: the page that contains it is returned, so links from notifications find it.
 */
function paginateRequests(requests, query) {
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 0, 0), MAX_PAGE_SIZE);
  if (!limit) {
    return { requests, total: requests.length };
  }

  const pageCount = Math.max(1, Math.ceil(requests.length / limit));
  const focusIndex = query.focus ? requests.findIndex((request) => request.id === query.focus) : -1;
  const page =
    focusIndex >= 0
      ? Math.floor(focusIndex / limit) + 1
      : Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), pageCount);
  return { requests: requests.slice((page - 1) * limit, page * limit), total: requests.length, page };
}

function canViewRequest(user, request) {
  if (request.userId === user.id) {
    return true;
  }

  if (["DIRECTOR", "ADMIN"].includes(user.roleCode)) {
    return true;
  }

  if (request.currentRecipientRole === user.roleCode) {
    return true;
  }

  return request.routeHistory.some(
    (step) => step.actorUserId === user.id || step.targetRoleCode === user.roleCode
  );
}

function parseSubmittedStatus(status) {
  const normalizedStatus = normalizeRequestStatus(status);
  return normalizedStatus === STATUS_DRAFT ? STATUS_DRAFT : STATUS_DIRECTOR_REVIEW;
}

function buildRouteStep({ actor, status, targetRoleCode, comment, signatureName }) {
  return {
    id: createId("route"),
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRoleCode: actor.roleCode,
    actorRoleTitle: getRoleTitle(actor.roleCode),
    status: normalizeRequestStatus(status),
    targetRoleCode,
    targetRoleTitle: getRoleTitle(targetRoleCode),
    comment: comment || "",
    signatureName: signatureName || "",
    createdAt: new Date().toISOString(),
  };
}

function notifyUsers(db, userIds, title, text, createdAt, targetPath = "/requests") {
  userIds.filter(Boolean).forEach((userId) => {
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

function getRequestTargetPath(requestId) {
  return `/requests?request=${encodeURIComponent(requestId)}`;
}

function upsertOfficialDocument(db, request, director, officialDocument, now) {
  const existingDocument = db.documents.find((item) => item.sourceRequestId === request.id);
  const numberInfo = getOrCreateDocumentNumber(db, "statements", existingDocument || officialDocument);

  db.documents = db.documents.filter((item) => item.sourceRequestId !== request.id);
  db.documents.unshift({
    id: createId("doc"),
    ...numberInfo,
    title: request.documentTitle,
    filePath: officialDocument.filePath,
    fileName: officialDocument.originalTitle || officialDocument.fileName,
    uploadedBy: director.id,
    category: "statements",
    description: request.reason,
    createdAt: now,
    updatedAt: now,
    sourceRequestId: request.id,
    isOfficial: true,
    status: "approved",
    approvedBy: director.id,
    approvedAt: now,
    digitalSignature: {
      signedBy: request.directorSignature?.signedBy || director.fullName,
      signedByUserId: director.id,
      signedByRole: director.roleCode,
      signedAt: request.directorSignature?.signedAt || now,
      verificationMethod: request.directorSignature?.type || "EDS",
    },
    officialDocument: {
      fileName: officialDocument.fileName,
      filePath: officialDocument.filePath,
      originalTitle: officialDocument.originalTitle,
      mimeType: officialDocument.mimeType,
      generatedAt: officialDocument.generatedAt,
      documentNumber: numberInfo.documentNumber,
    },
  });
}

module.exports = {
  STATUS_COMPLETED,
  STATUS_DIRECTOR_REVIEW,
  STATUS_DIRECTOR_SIGNED,
  STATUS_DRAFT,
  STATUS_REJECTED,
  STATUS_RETURNED,
  STATUS_TO_ACADEMIC_OFFICE,
  STATUS_TO_ACCOUNTING,
  STATUS_TO_HR,
  applyRequestFilters,
  buildRouteStep,
  canViewRequest,
  countRequestGroups,
  decorateRequest,
  getRequestTargetPath,
  normalizeRequest,
  notifyUsers,
  paginateRequests,
  parseSubmittedStatus,
  requestGroup,
  sortRequests,
  upsertOfficialDocument,
};
