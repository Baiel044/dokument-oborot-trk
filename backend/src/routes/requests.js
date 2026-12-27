const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { authenticate } = require("../middleware/auth");
const { uploadDocumentFile } = require("../middleware/documentUpload");
const { appendAuditLog, createId, readDb, writeDb } = require("../data/store");
const { getRoleTitle, normalizeRequestStatus } = require("../utils/catalogs");
const { UPLOAD_DIR } = require("../utils/config");
const { requestDueDate } = require("../utils/deadlines");
const { getOrCreateDocumentNumber } = require("../utils/documentNumbering");
const { removeUnreferencedFiles } = require("../utils/uploadCleanup");
const { generateOfficialRequestPdf } = require("../utils/officialPdf");
const { getRequestFields, parseRequestDetails } = require("../utils/requestDetails");
const {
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
} = require("../utils/requestWorkflow");

const router = express.Router();

router.get("/", authenticate, (req, res) => {
  const db = readDb();
  const decoratedRequests = db.requests.map((request) => decorateRequest(request, db.users));
  let requests = decoratedRequests;

  if (req.user.roleCode === "TEACHER") {
    requests = decoratedRequests.filter((request) => request.userId === req.user.id);
  } else if (req.user.roleCode === "HR" || req.user.roleCode === "ACCOUNTANT") {
    requests = decoratedRequests.filter((request) => request.currentRecipientRole === req.user.roleCode);
  } else if (req.user.roleCode === "ACADEMIC_OFFICE") {
    requests = decoratedRequests.filter((request) => request.currentRecipientRole === "ACADEMIC_OFFICE");
  } else if (req.user.roleCode === "DIRECTOR") {
    requests = decoratedRequests.filter(
      (request) =>
        request.currentRecipientRole === "DIRECTOR" ||
        request.routeHistory.some((step) => step.actorUserId === req.user.id)
    );
  }

  requests = applyRequestFilters(requests, req.query);
  const counts = countRequestGroups(requests);
  const group = String(req.query.group || "").trim();
  if (group) {
    requests = requests.filter((request) => requestGroup(request) === group);
  }
  res.json({ ...paginateRequests(sortRequests(requests, group), req.query), counts });
});

router.post("/", authenticate, uploadDocumentFile("attachment"), (req, res) => {
  if (!["TEACHER", "ADMIN"].includes(req.user.roleCode)) {
    return res.status(403).json({ message: "Кайрылууну түзүү окутуучуга гана жеткиликтүү." });
  }

  const { type, reason, comment, status, documentTitle } = req.body;
  const normalizedType = String(type || "").trim();
  const normalizedReason = String(reason || "").trim();
  const normalizedComment = String(comment || "").trim();
  const normalizedDocumentTitle = String(documentTitle || "").trim();

  const missingFields = [];
  if (!normalizedType) {
    missingFields.push("кайрылуунун түрү");
  }
  if (!normalizedDocumentTitle) {
    missingFields.push("документтин аталышы");
  }
  if (!normalizedReason) {
    missingFields.push("кайрылуунун мазмуну");
  }

  if (missingFields.length) {
    return res.status(400).json({ message: `Талааларды толтуруңуз: ${missingFields.join(", ")}.` });
  }

  const details = parseRequestDetails(normalizedType, req.body);
  if (details.message) {
    return res.status(400).json({ message: details.message });
  }

  const db = readDb();
  const createdAt = new Date().toISOString();
  // Requests with a period start today and last the whole day unless the author says otherwise.
  const periodDefaults = getRequestFields(normalizedType).includes("period")
    ? {
        startDate: details.values.startDate || createdAt.slice(0, 10),
        endDate: details.values.endDate || createdAt.slice(0, 10),
        absenceTime: getRequestFields(normalizedType).includes("student")
          ? ""
          : details.values.absenceTime || "Толук күн",
      }
    : {};
  const parsedStatus = parseSubmittedStatus(status);
  const routeHistory = [
    buildRouteStep({
      actor: req.user,
      status: parsedStatus,
      targetRoleCode: parsedStatus === STATUS_DRAFT ? "TEACHER" : "DIRECTOR",
      comment: normalizedComment,
    }),
  ];

  const request = {
    id: createId("req"),
    userId: req.user.id,
    type: normalizedType,
    documentTitle: normalizedDocumentTitle,
    reason: normalizedReason,
    comment: normalizedComment,
    ...details.values,
    ...periodDefaults,
    status: parsedStatus,
    // The director has three working days to act on a request sent to them.
    dueDate: parsedStatus === STATUS_DIRECTOR_REVIEW ? requestDueDate() : "",
    initialRecipientRole: "DIRECTOR",
    currentRecipientRole: parsedStatus === STATUS_DRAFT ? "TEACHER" : "DIRECTOR",
    directorComment: "",
    directorSignature: null,
    officialDocument: null,
    isOfficial: false,
    attachment: req.file
      ? {
          fileName: req.file.originalname,
          filePath: `/uploads/${req.file.filename}`,
          mimeType: req.file.mimetype,
          size: req.file.size,
        }
      : null,
    routeHistory,
    createdAt,
    updatedAt: createdAt,
  };

  db.requests.unshift(request);

  if (request.status !== STATUS_DRAFT) {
    const directorIds = db.users
      .filter((user) => ["DIRECTOR", "ADMIN"].includes(user.roleCode))
      .map((user) => user.id);

    notifyUsers(
      db,
      directorIds,
      "Окутуучудан жаңы кайрылуу",
      `${req.user.fullName} "${request.documentTitle}" документин директорго жөнөттү.`,
      createdAt,
      getRequestTargetPath(request.id)
    );
  }

  writeDb(db);
  appendAuditLog({
    userId: req.user.id,
    action: "Окутуучунун кайрылуусу түзүлдү",
    entityType: "request",
    entityId: request.id,
    req,
  });

  res.status(201).json({ request: decorateRequest(request, db.users) });
});

// Checks edit rights before multer stores anything on disk.
function requireRequestEditPermission(req, res, next) {
  const db = readDb();
  const request = db.requests.find((item) => item.id === req.params.id);
  if (!request) {
    return res.status(404).json({ message: "Кайрылуу табылган жок." });
  }
  if (request.userId !== req.user.id && req.user.roleCode !== "ADMIN") {
    return res.status(403).json({ message: "Бул кайрылууну түзөтүүгө укук жетишсиз." });
  }
  return next();
}

router.put("/:id", authenticate, requireRequestEditPermission, uploadDocumentFile("attachment"), (req, res) => {
  const db = readDb();
  const requestIndex = db.requests.findIndex((item) => item.id === req.params.id);

  if (requestIndex === -1) {
    return res.status(404).json({ message: "Кайрылуу табылган жок." });
  }

  const request = normalizeRequest(db.requests[requestIndex], db.users);
  const canEdit = request.userId === req.user.id || req.user.roleCode === "ADMIN";

  if (!canEdit) {
    return res.status(403).json({ message: "Бул кайрылууну түзөтүүгө укук жетишсиз." });
  }

  if (![STATUS_DRAFT, STATUS_RETURNED].includes(request.status)) {
    return res.status(400).json({ message: "Долбоорду же кайтарылган кайрылууну гана түзөтүүгө болот." });
  }

  const nextType = String(req.body.type ?? request.type ?? "").trim();
  const nextDocumentTitle = String(req.body.documentTitle ?? request.documentTitle ?? "").trim();
  const nextReason = String(req.body.reason ?? request.reason ?? "").trim();
  const nextComment = String(req.body.comment ?? request.comment ?? "").trim();

  if (!nextType || !nextDocumentTitle || !nextReason) {
    return res.status(400).json({ message: "Кайрылуунун түрүн, документтин аталышын жана мазмунун толтуруңуз." });
  }

  // Fields missing from the form keep their saved values.
  const details = parseRequestDetails(nextType, {
    startDate: req.body.startDate ?? request.startDate,
    endDate: req.body.endDate ?? request.endDate,
    absenceTime: req.body.absenceTime ?? request.absenceTime,
    amount: req.body.amount ?? request.amount,
    items: req.body.items ?? request.items,
    destination: req.body.destination ?? request.destination,
    purpose: req.body.purpose ?? request.purpose,
    studentGroup: req.body.studentGroup ?? request.studentGroup,
    studentName: req.body.studentName ?? request.studentName,
    studentReason: req.body.studentReason ?? request.studentReason,
    students: req.body.students ?? request.students,
    eventDate: req.body.eventDate ?? request.eventDate,
  });
  if (details.message) {
    return res.status(400).json({ message: details.message });
  }

  const now = new Date().toISOString();
  const previousAttachment = request.attachment;
  request.type = nextType;
  request.documentTitle = nextDocumentTitle;
  request.reason = nextReason;
  request.comment = nextComment;
  Object.assign(request, details.values);
  request.currentRecipientRole = "TEACHER";
  request.updatedAt = now;

  if (req.file) {
    request.attachment = {
      fileName: req.file.originalname,
      filePath: `/uploads/${req.file.filename}`,
      mimeType: req.file.mimetype,
      size: req.file.size,
    };

    if (previousAttachment?.filePath) {
      const previousFilePath = path.join(UPLOAD_DIR, path.basename(previousAttachment.filePath));
      if (fs.existsSync(previousFilePath)) {
        fs.unlinkSync(previousFilePath);
      }
    }
  }

  request.routeHistory = [
    ...request.routeHistory,
    buildRouteStep({
      actor: req.user,
      status: request.status,
      targetRoleCode: "TEACHER",
      comment: nextComment || "Кайрылуу түзөтүлдү",
    }),
  ];

  db.requests[requestIndex] = request;
  writeDb(db);

  appendAuditLog({
    userId: req.user.id,
    action: "Кайрылуу түзөтүлдү",
    entityType: "request",
    entityId: request.id,
    req,
  });

  res.json({ request: decorateRequest(request, db.users) });
});

router.put("/:id/submit", authenticate, (req, res) => {
  const db = readDb();
  const requestIndex = db.requests.findIndex((item) => item.id === req.params.id);

  if (requestIndex === -1) {
    return res.status(404).json({ message: "Кайрылуу табылган жок." });
  }

  const request = normalizeRequest(db.requests[requestIndex], db.users);
  const canSubmit = request.userId === req.user.id || req.user.roleCode === "ADMIN";

  if (!canSubmit) {
    return res.status(403).json({ message: "Бул кайрылууну кайра жөнөтүүгө укук жетишсиз." });
  }

  if (![STATUS_DRAFT, STATUS_RETURNED].includes(request.status)) {
    return res.status(400).json({ message: "Директорго долбоорду же кайтарылган кайрылууну гана жөнөтүүгө болот." });
  }

  const now = new Date().toISOString();
  request.status = STATUS_DIRECTOR_REVIEW;
  request.currentRecipientRole = "DIRECTOR";
  request.dueDate = requestDueDate();
  request.reminders = {};
  request.updatedAt = now;
  request.routeHistory = [
    ...request.routeHistory,
    buildRouteStep({
      actor: req.user,
      status: STATUS_DIRECTOR_REVIEW,
      targetRoleCode: "DIRECTOR",
      comment: String(req.body.comment || "").trim(),
    }),
  ];

  db.requests[requestIndex] = request;

  const directorIds = db.users
    .filter((user) => ["DIRECTOR", "ADMIN"].includes(user.roleCode))
    .map((user) => user.id);

  notifyUsers(
    db,
    directorIds,
    "Кайрылуу кайра жөнөтүлдү",
    `${req.user.fullName} "${request.documentTitle}" документин директорго кайра жөнөттү.`,
    now,
    getRequestTargetPath(request.id)
  );

  writeDb(db);
  appendAuditLog({
    userId: req.user.id,
    action: "Кайрылуу директорго кайра жөнөтүлдү",
    entityType: "request",
    entityId: request.id,
    req,
  });

  res.json({ request: decorateRequest(request, db.users) });
});

router.put("/:id/complete", authenticate, (req, res) => {
  const db = readDb();
  const requestIndex = db.requests.findIndex((item) => item.id === req.params.id);

  if (requestIndex === -1) {
    return res.status(404).json({ message: "Кайрылуу табылган жок." });
  }

  const request = normalizeRequest(db.requests[requestIndex], db.users);
  const allowedRecipientRoles = ["ACADEMIC_OFFICE", "HR", "ACCOUNTANT"];
  const canComplete =
    allowedRecipientRoles.includes(req.user.roleCode) && request.currentRecipientRole === req.user.roleCode;

  if (!canComplete && !["ADMIN", "DIRECTOR"].includes(req.user.roleCode)) {
    return res.status(403).json({ message: "Документти учурдагы бөлүм же жетекчилик гана аткарылды деп белгилей алат." });
  }

  if (!request.isOfficial || !request.officialDocument) {
    return res.status(400).json({ message: "Расмий PDF түзүлгөн документ гана аткарылды деп белгиленет." });
  }

  const now = new Date().toISOString();
  const comment = String(req.body.comment || "").trim();
  request.status = STATUS_COMPLETED;
  request.currentRecipientRole = null;
  request.completedAt = now;
  request.completedBy = req.user.id;
  request.completedComment = comment;
  request.updatedAt = now;
  request.routeHistory = [
    ...request.routeHistory,
    buildRouteStep({
      actor: req.user,
      status: STATUS_COMPLETED,
      targetRoleCode: null,
      comment,
    }),
  ];

  db.requests[requestIndex] = request;

  const directorIds = db.users
    .filter((user) => ["DIRECTOR", "ADMIN"].includes(user.roleCode))
    .map((user) => user.id);

  notifyUsers(
    db,
    [request.userId, ...directorIds],
    "Документ аткарылды",
    `"${request.documentTitle}" документи ${getRoleTitle(req.user.roleCode)} тарабынан аткарылды деп белгиленди.`,
    now,
    getRequestTargetPath(request.id)
  );

  writeDb(db);
  appendAuditLog({
    userId: req.user.id,
    action: "Документ аткарылды деп белгиленди",
    entityType: "request",
    entityId: request.id,
    req,
  });

  res.json({ request: decorateRequest(request, db.users) });
});

router.get("/:id", authenticate, (req, res) => {
  const db = readDb();
  const rawRequest = db.requests.find((item) => item.id === req.params.id);

  if (!rawRequest) {
    return res.status(404).json({ message: "Кайрылуу табылган жок." });
  }

  const request = decorateRequest(rawRequest, db.users);

  if (!canViewRequest(req.user, request)) {
    return res.status(403).json({ message: "Укук жетишсиз." });
  }

  res.json({ request });
});

async function updateRequestStatus(req, res) {
  try {
    if (!["DIRECTOR", "ADMIN"].includes(req.user.roleCode)) {
      return res.status(403).json({ message: "Маршруттоо директорго гана жеткиликтүү." });
    }

    const { status, directorComment, nextRoleCode, signatureName } = req.body;
    const db = readDb();
    const requestIndex = db.requests.findIndex((item) => item.id === req.params.id);

    if (requestIndex === -1) {
      return res.status(404).json({ message: "Кайрылуу табылган жок." });
    }

    const request = normalizeRequest(db.requests[requestIndex], db.users);
    if (request.currentRecipientRole !== "DIRECTOR") {
      return res.status(400).json({ message: "Бул документ директордун кароосун күтүп жаткан жок." });
    }

    const normalizedStatus = normalizeRequestStatus(status);
    const isApprovalAction = normalizedStatus === STATUS_DIRECTOR_SIGNED || nextRoleCode === "DIRECTOR";
    const now = new Date().toISOString();

    if (isApprovalAction) {
      const author = db.users.find((user) => user.id === request.userId);
      const director = db.users.find((user) => user.id === req.user.id);
      // An administrator may sign too, but the letter is always addressed to the college director.
      const addressee =
        director?.roleCode === "DIRECTOR"
          ? director
          : db.users.find((user) => user.roleCode === "DIRECTOR" && user.status === "active") || director;
      const existingOfficialDocument = db.documents.find((item) => item.sourceRequestId === request.id);
      const numberInfo = getOrCreateDocumentNumber(db, "statements", existingOfficialDocument);

      request.status = STATUS_DIRECTOR_SIGNED;
      request.currentRecipientRole = "DIRECTOR";
      request.directorComment = directorComment ?? request.directorComment;
      request.updatedAt = now;

      const { signatureCode, document } = await generateOfficialRequestPdf({
        request: {
          ...request,
          updatedAt: now,
          directorComment: directorComment ?? request.directorComment,
          documentNumber: numberInfo.documentNumber,
        },
        author,
        director,
        addressee,
      });
      Object.assign(document, numberInfo);

      request.directorSignature = {
        signedBy: signatureName || req.user.fullName,
        signedAt: now,
        signerRoleTitle: getRoleTitle(req.user.roleCode),
        signatureCode,
        type: "EDS",
      };
      request.officialDocument = document;
      request.isOfficial = true;
      request.routeHistory = [
        ...request.routeHistory,
        buildRouteStep({
          actor: req.user,
          status: STATUS_DIRECTOR_SIGNED,
          targetRoleCode: "DIRECTOR",
          comment: directorComment,
          signatureName: signatureName || req.user.fullName,
        }),
      ];

      db.requests[requestIndex] = request;
      upsertOfficialDocument(db, request, req.user, document, now);

      notifyUsers(
        db,
        [request.userId],
        "Документ расмий болуп бекитилди",
        `"${request.documentTitle}" документи директор тарабынан ЭЦП менен бекитилип, расмий PDF түзүлдү.`,
        now,
        getRequestTargetPath(request.id)
      );

      writeDb(db);
      appendAuditLog({
        userId: req.user.id,
        action: "Документ ЭЦП менен бекитилип, расмий PDF түзүлдү",
        entityType: "request",
        entityId: request.id,
        req,
      });
      return res.json({ request: decorateRequest(request, db.users) });
    }

    if (!request.isOfficial || !request.directorSignature || !request.officialDocument) {
      const canFinishBeforeSignature = [STATUS_RETURNED, STATUS_REJECTED].includes(normalizedStatus);

      if (!canFinishBeforeSignature) {
        return res.status(400).json({ message: "Адегенде документти «Одобрить» баскычы менен расмий бекитиңиз." });
      }

      request.status = normalizedStatus;
      request.currentRecipientRole = normalizedStatus === STATUS_RETURNED ? "TEACHER" : null;
      request.directorComment = directorComment ?? request.directorComment;
      request.updatedAt = now;
      request.routeHistory = [
        ...request.routeHistory,
        buildRouteStep({
          actor: req.user,
          status: normalizedStatus,
          targetRoleCode: request.currentRecipientRole,
          comment: directorComment,
          signatureName: signatureName || req.user.fullName,
        }),
      ];

      db.requests[requestIndex] = request;

      notifyUsers(
        db,
        [request.userId],
        normalizedStatus === STATUS_RETURNED ? "Кайрылуу кайра иштөөгө кайтарылды" : "Кайрылуу четке кагылды",
        normalizedStatus === STATUS_RETURNED
          ? `"${request.documentTitle}" документи директор тарабынан кайра иштөөгө кайтарылды.`
          : `"${request.documentTitle}" документи директор тарабынан четке кагылды.`,
        now,
        getRequestTargetPath(request.id)
      );

      writeDb(db);
      appendAuditLog({
        userId: req.user.id,
        action:
          normalizedStatus === STATUS_RETURNED
            ? "Кайрылуу окутуучуга кайтарылды"
            : "Кайрылуу четке кагылды",
        entityType: "request",
        entityId: request.id,
        req,
      });

      return res.json({ request: decorateRequest(request, db.users) });
    }

    let resolvedTargetRole = nextRoleCode;
    if (!resolvedTargetRole) {
      resolvedTargetRole =
        normalizedStatus === STATUS_TO_ACADEMIC_OFFICE
          ? "ACADEMIC_OFFICE"
          : normalizedStatus === STATUS_TO_HR
          ? "HR"
          : normalizedStatus === STATUS_TO_ACCOUNTING
            ? "ACCOUNTANT"
            : "TEACHER";
    }

    const allowedTargets = ["ACADEMIC_OFFICE", "HR", "ACCOUNTANT", "TEACHER"];
    if (!allowedTargets.includes(resolvedTargetRole)) {
      return res.status(400).json({ message: "Документтин туура маршрутун көрсөтүңүз." });
    }

    const resolvedStatus =
      normalizedStatus ||
      (resolvedTargetRole === "ACADEMIC_OFFICE"
        ? STATUS_TO_ACADEMIC_OFFICE
        : resolvedTargetRole === "HR"
        ? STATUS_TO_HR
        : resolvedTargetRole === "ACCOUNTANT"
          ? STATUS_TO_ACCOUNTING
          : STATUS_RETURNED);

    request.status = resolvedStatus;
    request.currentRecipientRole = resolvedTargetRole;
    request.directorComment = directorComment ?? request.directorComment;
    request.updatedAt = now;
    request.routeHistory = [
      ...request.routeHistory,
      buildRouteStep({
        actor: req.user,
        status: resolvedStatus,
        targetRoleCode: resolvedTargetRole,
        comment: directorComment,
        signatureName: signatureName || req.user.fullName,
      }),
    ];

    db.requests[requestIndex] = request;

    const targetUserIds =
      resolvedTargetRole === "TEACHER"
        ? [request.userId]
        : db.users.filter((user) => user.roleCode === resolvedTargetRole).map((user) => user.id);

    notifyUsers(
      db,
      targetUserIds,
      "Расмий документ келип түштү",
      `Директор "${request.documentTitle}" документин "${getRoleTitle(resolvedTargetRole)}" бөлүмүнө жөнөттү.`,
      now,
      getRequestTargetPath(request.id)
    );

    if (resolvedTargetRole !== "TEACHER") {
      notifyUsers(
        db,
        [request.userId],
        "Документ жөнөтүлдү",
        `"${request.documentTitle}" расмий документи "${getRoleTitle(resolvedTargetRole)}" бөлүмүнө жөнөтүлдү.`,
        now,
        getRequestTargetPath(request.id)
      );
    }

    writeDb(db);
    appendAuditLog({
      userId: req.user.id,
      action: `Расмий документ "${getRoleTitle(resolvedTargetRole)}" бөлүмүнө жөнөтүлдү`,
      entityType: "request",
      entityId: request.id,
      req,
    });

    return res.json({ request: decorateRequest(request, db.users) });
  } catch (error) {
    return res.status(400).json({ message: error.message || "Кайрылууну иштетүүдө ката кетти." });
  }
}

router.put("/:id/status", authenticate, updateRequestStatus);
router.patch("/:id/status", authenticate, updateRequestStatus);

router.delete("/:id", authenticate, (req, res) => {
  if (!["DIRECTOR", "ADMIN"].includes(req.user.roleCode)) {
    return res.status(403).json({ message: "Кайрылууну директор же администратор гана өчүрө алат." });
  }

  const db = readDb();
  const requestIndex = db.requests.findIndex((item) => item.id === req.params.id);

  if (requestIndex === -1) {
    return res.status(404).json({ message: "Кайрылуу табылган жок." });
  }

  // The official document of a signed request has its own archive record and stays there with its PDF.
  const [request] = db.requests.splice(requestIndex, 1);
  db.notifications = db.notifications.filter((item) => item.targetPath !== getRequestTargetPath(request.id));
  writeDb(db);
  removeUnreferencedFiles(
    db,
    [request.attachment?.filePath, request.officialDocument?.filePath]
      .filter(Boolean)
      .map((filePath) => path.basename(String(filePath)))
  );

  appendAuditLog({
    userId: req.user.id,
    action: "Кайрылуу өчүрүлдү",
    entityType: "request",
    entityId: request.id,
    req,
    metadata: {
      documentTitle: request.documentTitle,
      type: request.type,
      status: request.status,
      authorId: request.userId,
    },
  });

  return res.json({ message: "Кайрылуу өчүрүлдү." });
});

router.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ message: "Кайрылуунун файлын жүктөө мүмкүн болгон жок." });
  }

  if (error) {
    return res.status(400).json({ message: error.message || "Кайрылууну иштетүүдө ката кетти." });
  }

  return res.status(500).json({ message: "Ички сервердик ката." });
});

module.exports = router;
