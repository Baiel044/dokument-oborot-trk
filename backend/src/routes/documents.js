const express = require("express");
const path = require("path");
const multer = require("multer");
const { authenticate } = require("../middleware/auth");
const { uploadDocumentFile } = require("../middleware/documentUpload");
const letterheadTemplateRoutes = require("./letterheadTemplate");
const { appendAuditLog, createId, readDb, writeDb } = require("../data/store");
const { DOCUMENT_CATEGORIES, normalizeDocumentCategory } = require("../utils/catalogs");
const { collegeDate, formatDueDate, isDateString } = require("../utils/deadlines");
const { createDocumentNumber } = require("../utils/documentNumbering");
const {
  generateLetterheadDocumentPdf,
  generateOfficialDocumentPdf,
} = require("../utils/letterheadDocumentPdf");
const { removeUnreferencedFiles } = require("../utils/uploadCleanup");
const {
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
} = require("../utils/documentWorkflow");
const {
  appendOfficialPdfAudit,
  attachOfficialPdfToDocument,
  buildOfficialPdfResponse,
  getOfficialPdfRecord,
  getUsableOfficialPdf,
  getUsableRequestLetter,
  isOfficialPdfCurrent,
} = require("../utils/documentOfficialPdf");

const router = express.Router();
const ASSIGNMENT_TYPES = ["execution", "review"];
const ASSIGNMENT_STATUSES = ["sent", "read", "completed"];

async function updateDocumentStatusWorkflow(req, res, statusOverride) {
  const db = readDb();
  const document = db.documents.find((item) => item.id === req.params.id);

  if (!document) {
    return res.status(404).json({ message: "Документ табылган жок." });
  }

  const status = normalizeDocumentStatus(statusOverride || req.body.status);
  if (!status) {
    return res.status(400).json({ message: "Документтин статусу туура эмес." });
  }

  const oldStatus = getDocumentStatus(document);
  const allowedNextStatuses = DOCUMENT_STATUS_TRANSITIONS[oldStatus] || [];
  if (!allowedNextStatuses.includes(status)) {
    return res.status(400).json({
      message: `Документти «${DOCUMENT_STATUS_LABELS[oldStatus]}» абалынан «${DOCUMENT_STATUS_LABELS[status]}» абалына өткөрүүгө болбойт.`,
    });
  }

  if (!canChangeDocumentStatus(req.user, document, status)) {
    return res.status(403).json({ message: "Документтин статусун өзгөртүүгө укук жетишсиз." });
  }

  const now = new Date().toISOString();
  const comment = String(req.body.comment || req.body.reason || "").trim();
  const action = String(req.body.action || "").trim() || DOCUMENT_STATUS_ACTIONS[status] || "status_changed";

  document.status = status;
  document.statusComment = comment || document.statusComment || "";
  document.currentRecipientRole = getDocumentRecipientRole(status);
  document.updatedAt = now;

  if (status === "approved") {
    document.approvedAt = now;
    document.approvedBy = req.user.id;
  }

  if (status === "returned") {
    document.returnedAt = now;
    document.returnedBy = req.user.id;
    document.returnComment = comment;
  }

  if (status === "rejected") {
    document.rejectedAt = now;
    document.rejectedBy = req.user.id;
    document.rejectComment = comment;
  }

  if (status === "completed") {
    document.completedAt = now;
    document.completedBy = req.user.id;
    document.completeComment = comment;
  }

  appendDocumentRouteHistory(
    document,
    buildDocumentRouteStep({
      user: req.user,
      status,
      action,
      comment,
      createdAt: now,
    })
  );
  addDocumentNotifications(db, req, document, status, oldStatus, now);

  let officialPdfResult = null;
  let pdfWarning = "";
  let pdfGenerationError = null;

  if (status === "approved") {
    try {
      officialPdfResult = await attachOfficialPdfToDocument(db, req, document);
    } catch (error) {
      pdfGenerationError = error;
      pdfWarning = "Документ бекитилди, бирок расмий PDF түзүлгөн жок. PDFти өзүнчө түзүңүз.";
      console.error(`Official PDF generation failed for document ${document.id}:`, error);
    }
  }

  writeDb(db);
  appendAuditLog({
    userId: req.user.id,
    action: "Document status changed",
    entityType: "document",
    entityId: document.id,
    req,
    metadata: {
      oldStatus,
      newStatus: status,
      action,
      changedAt: now,
      comment,
    },
  });

  if (officialPdfResult?.generated) {
    appendOfficialPdfAudit(req, document, officialPdfResult.officialPdf, { source: "approve" });
  }

  if (pdfGenerationError) {
    appendAuditLog({
      userId: req.user.id,
      action: "Official document PDF generation failed",
      entityType: "document",
      entityId: document.id,
      req,
      metadata: {
        source: "approve",
        error: pdfGenerationError.message || String(pdfGenerationError),
      },
    });
  }

  const response = { document: decorateDocument(document, db.users) };
  if (officialPdfResult?.officialPdf) {
    response.officialPdf = buildOfficialPdfResponse(officialPdfResult.officialPdf);
    response.officialPdfReused = officialPdfResult.reused;
  }
  if (pdfWarning) {
    response.warning = pdfWarning;
  }

  return res.json(response);
}

router.get("/", authenticate, (req, res) => {
  const db = readDb();

  const categoryFilter = normalizeDocumentCategory(req.query.category) || String(req.query.category || "").trim();
  const sourceFilter = String(req.query.source || "").trim();

  const ownRequestIds = getOwnRequestIds(db, req.user);
  const documents = db.documents
    .map((document) => getVisibleDocument(req.user, document, ownRequestIds))
    .filter(Boolean)
    .filter((document) => {
      if (categoryFilter && getEffectiveDocumentCategory(document) !== categoryFilter) {
        return false;
      }

      if (sourceFilter === "letterhead" && !document.generatedOnLetterhead) {
        return false;
      }

      if (sourceFilter === "official" && !document.isOfficial && !document.sourceRequestId) {
        return false;
      }

      if (sourceFilter === "uploaded" && (document.generatedOnLetterhead || document.isOfficial || document.sourceRequestId)) {
        return false;
      }

      return true;
    })
    .map((document) => decorateDocument({ ...document, category: getEffectiveDocumentCategory(document) }, db.users));

  res.json({ documents });
});

router.post("/", authenticate, uploadDocumentFile("file"), (req, res) => {
  const db = readDb();
  const category = normalizeDocumentCategory(req.body.category);
  const initialStatus = parseInitialDocumentStatus(req.body.status);

  if (!req.file) {
    return res.status(400).json({ message: "Документ файлын жүктөңүз." });
  }

  if (!DOCUMENT_CATEGORIES.includes(category)) {
    return res.status(400).json({ message: "Документтин туура категориясын тандаңыз." });
  }

  if (!initialStatus) {
    return res.status(400).json({ message: "Жаңы документ долбоор же жөнөтүлгөн абалда гана түзүлөт." });
  }
  const createdAt = new Date().toISOString();
  const numberInfo = createDocumentNumber(db, category);
  const title = String(req.body.title || req.file.originalname).trim();
  const description = String(req.body.description || "").trim();
  const document = {
    id: createId("doc"),
    ...numberInfo,
    title: title || req.file.originalname,
    filePath: `/uploads/${req.file.filename}`,
    fileName: req.file.originalname,
    uploadedBy: req.user.id,
    category,
    description,
    status: initialStatus,
    currentRecipientRole: getDocumentRecipientRole(initialStatus),
    createdAt,
  };
  addInitialDocumentHistory(document, req.user, initialStatus, description, createdAt);
  addDocumentNotifications(db, req, document, initialStatus, DEFAULT_DOCUMENT_STATUS, createdAt);

  db.documents.unshift(document);
  writeDb(db);

  appendAuditLog({
    userId: req.user.id,
    action: "Документ жүктөлдү",
    entityType: "document",
    entityId: document.id,
    req,
    metadata: {
      status: initialStatus,
      action: initialStatus === "submitted" ? "submitted" : "created",
    },
  });

  res.status(201).json({ document: decorateDocument(document, db.users) });
});

router.post("/generate-letterhead", authenticate, async (req, res) => {
  try {
    const db = readDb();
    const category = normalizeDocumentCategory(req.body.category);
    const initialStatus = parseInitialDocumentStatus(req.body.status);
    const title = String(req.body.title || "").trim();
    const description = String(req.body.description || "").trim();

    if (!title) {
      return res.status(400).json({ message: "Документтин аталышын жазыңыз." });
    }

    if (!DOCUMENT_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Документтин туура категориясын тандаңыз." });
    }

    if (!initialStatus) {
      return res.status(400).json({ message: "Жаңы документ долбоор же жөнөтүлгөн абалда гана түзүлөт." });
    }
    const createdAt = new Date().toISOString();
    const numberInfo = createDocumentNumber(db, category);
    const categoryTitles = {
      statements: "Заявления",
      orders: "Приказы",
      certificates: "Справки",
      incoming: "Входящие документы",
      outgoing: "Исходящие документы",
      reports: "Отчёты",
    };

    const generatedFile = await generateLetterheadDocumentPdf({
      title,
      categoryTitle: categoryTitles[category] || category,
      description,
      author: req.user,
      documentNumber: numberInfo.documentNumber,
    });

    const document = {
      id: createId("doc"),
      ...numberInfo,
      title,
      filePath: generatedFile.filePath,
      fileName: generatedFile.originalTitle,
      uploadedBy: req.user.id,
      category,
      description,
      status: initialStatus,
      currentRecipientRole: getDocumentRecipientRole(initialStatus),
      createdAt,
      generatedOnLetterhead: true,
    };
    addInitialDocumentHistory(document, req.user, initialStatus, description, createdAt);
    addDocumentNotifications(db, req, document, initialStatus, DEFAULT_DOCUMENT_STATUS, createdAt);

    db.documents.unshift(document);
    writeDb(db);

    appendAuditLog({
      userId: req.user.id,
      action: "Документ фирмалык бланкта түзүлдү",
      entityType: "document",
      entityId: document.id,
      req,
      metadata: {
        status: initialStatus,
        action: initialStatus === "submitted" ? "submitted" : "created",
      },
    });

    return res.status(201).json({ document: decorateDocument(document, db.users) });
  } catch (error) {
    return res.status(400).json({ message: error.message || "Фирмалык бланкта документ түзүүдө ката кетти." });
  }
});

router.use("/letterhead-template", letterheadTemplateRoutes);

router.get("/:id", authenticate, (req, res) => {
  const db = readDb();
  const document = db.documents.find((item) => item.id === req.params.id);

  if (!document) {
    return res.status(404).json({ message: "Документ табылган жок." });
  }

  const visibleDocument = getVisibleDocument(req.user, document, getOwnRequestIds(db, req.user));
  if (!visibleDocument) {
    return res.status(403).json({ message: "Документти көрүүгө укук жетишсиз." });
  }

  res.json({ document: decorateDocument(visibleDocument, db.users) });
});

router.patch("/:id/status", authenticate, (req, res) => updateDocumentStatusWorkflow(req, res));

router.post("/:id/approve", authenticate, (req, res) => {
  if (!["ADMIN", "DIRECTOR"].includes(req.user.roleCode)) {
    return res.status(403).json({ message: "Документти бекитүү директорго же админге гана жеткиликтүү." });
  }

  return updateDocumentStatusWorkflow(req, res, "approved");
});

router.post("/:id/return", authenticate, (req, res) => {
  if (!["ADMIN", "DIRECTOR"].includes(req.user.roleCode)) {
    return res.status(403).json({ message: "Документти кайтаруу директорго же админге гана жеткиликтүү." });
  }

  return updateDocumentStatusWorkflow(req, res, "returned");
});

router.post("/:id/generate-pdf", authenticate, (req, res) => {
  const db = readDb();
  const document = db.documents.find((item) => item.id === req.params.id);

  if (!document) {
    return res.status(404).json({ message: "Документ табылган жок." });
  }

  const visibleDocument = getVisibleDocument(req.user, document, getOwnRequestIds(db, req.user));
  if (!visibleDocument) {
    return res.status(403).json({ message: "Документти көрүүгө укук жетишсиз." });
  }

  // The letter of a signed request is its official PDF; a second one is never made.
  const requestLetter = getUsableRequestLetter(document);
  if (requestLetter) {
    return res.json({
      document: decorateDocument(visibleDocument, db.users),
      officialPdf: buildOfficialPdfResponse(requestLetter),
      officialPdfReused: true,
    });
  }

  const existingOfficialPdf = getUsableOfficialPdf(document);
  // An already issued PDF in an old layout may be refreshed by anyone who can see the document.
  if (!existingOfficialPdf) {
    if (!["ADMIN", "DIRECTOR"].includes(req.user.roleCode)) {
      return res.status(403).json({ message: "Расмий PDFти директор же администратор гана түзө алат." });
    }
    if (!["approved", "completed"].includes(getDocumentStatus(document))) {
      return res.status(400).json({ message: "Расмий PDF бекитилген документ үчүн гана түзүлөт." });
    }
  }

  if (existingOfficialPdf && isOfficialPdfCurrent(existingOfficialPdf)) {
    return res.json({
      document: decorateDocument(visibleDocument, db.users),
      officialPdf: buildOfficialPdfResponse(existingOfficialPdf),
      officialPdfReused: true,
    });
  }

  const author = db.users.find((user) => user.id === document.uploadedBy) || null;
  const director =
    db.users.find((user) => user.id === document.approvedBy) ||
    (req.user.roleCode === "DIRECTOR" ? req.user : null);
  const pdfDocumentData = {
    ...document,
    status: getDocumentStatus(document),
    routeHistory: Array.isArray(document.routeHistory) ? document.routeHistory : [],
  };

  return generateOfficialDocumentPdf({
    document: pdfDocumentData,
    author,
    director,
  })
    .then((officialPdf) => {
      const now = new Date().toISOString();

      document.officialPdf = officialPdf;
      document.isOfficial = true;
      document.officialPdfGeneratedAt = officialPdf.generatedAt;
      document.updatedAt = now;

      if (!existingOfficialPdf && document.uploadedBy && document.uploadedBy !== req.user.id) {
        db.notifications.unshift({
          id: createId("notif"),
          userId: document.uploadedBy,
          title: "Расмий PDF даяр",
          text: `"${document.title || document.fileName || document.documentNumber || document.id}" документи үчүн расмий PDF түзүлдү.`,
          targetPath: `/documents?document=${encodeURIComponent(document.id)}`,
          isRead: false,
          createdAt: now,
        });
      }

      writeDb(db);
      if (existingOfficialPdf) {
        removeUnreferencedFiles(db, [path.basename(existingOfficialPdf.filePath)]);
      }
      appendOfficialPdfAudit(req, document, officialPdf, { source: existingOfficialPdf ? "layout-refresh" : "manual" });

      return res.json({
        document: decorateDocument(getVisibleDocument(req.user, document, getOwnRequestIds(db, req.user)), db.users),
        officialPdf: {
          ...officialPdf,
          downloadPath: `/api/files/${officialPdf.fileName}`,
        },
      });
    })
    .catch((error) =>
      res.status(500).json({
        message: error.message || "PDF түзүүдө ката кетти.",
      })
    );
});

function requireAttachPermission(req, res, next) {
  const db = readDb();
  const document = db.documents.find((item) => item.id === req.params.id);
  if (!document) {
    return res.status(404).json({ message: "Документ табылган жок." });
  }
  if (!canAttachDocumentFile(req.user, document)) {
    return res.status(403).json({ message: "Документке файл кошууга укук жетишсиз." });
  }
  return next();
}

router.post("/:id/files", authenticate, requireAttachPermission, uploadDocumentFile("file"), (req, res) => {
  const db = readDb();
  const document = db.documents.find((item) => item.id === req.params.id);

  if (!document) {
    return res.status(404).json({ message: "Документ табылган жок." });
  }

  if (!canAttachDocumentFile(req.user, document)) {
    return res.status(403).json({ message: "Документке файл кошууга укук жетишсиз." });
  }

  if (!req.file) {
    return res.status(400).json({ message: "Документ файлын жүктөңүз." });
  }

  const now = new Date().toISOString();
  const file = {
    id: createId("file"),
    filePath: `/uploads/${req.file.filename}`,
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    uploadedBy: req.user.id,
    createdAt: now,
  };

  document.files = Array.isArray(document.files) ? document.files : [];
  document.files.unshift(file);
  document.updatedAt = now;

  if (!document.filePath) {
    document.filePath = file.filePath;
    document.fileName = file.fileName;
  }

  writeDb(db);
  appendAuditLog({
    userId: req.user.id,
    action: "Документке файл кошулду",
    entityType: "document",
    entityId: document.id,
    req,
    metadata: { fileName: file.fileName },
  });

  return res.status(201).json({ document: decorateDocument(document, db.users), file });
});

router.post("/:id/assign", authenticate, (req, res) => {
  if (!["DIRECTOR", "ADMIN"].includes(req.user.roleCode)) {
    return res.status(403).json({ message: "Документти жөнөтүү директорго гана жеткиликтүү." });
  }

  const db = readDb();
  const document = db.documents.find((item) => item.id === req.params.id);
  if (!document) {
    return res.status(404).json({ message: "Документ табылган жок." });
  }

  const recipientId = String(req.body.recipientId || "").trim();
  const assignmentType = String(req.body.assignmentType || "").trim();
  const comment = String(req.body.comment || "").trim();
  const dueDate = String(req.body.dueDate || "").trim();

  if (dueDate && !isDateString(dueDate)) {
    return res.status(400).json({ message: "Аткаруу мөөнөтүн туура көрсөтүңүз." });
  }
  if (dueDate && dueDate < collegeDate()) {
    return res.status(400).json({ message: "Аткаруу мөөнөтү бүгүнкү күндөн эрте боло албайт." });
  }

  if (!recipientId) {
    return res.status(400).json({ message: "Алуучуну тандаңыз." });
  }

  if (!ASSIGNMENT_TYPES.includes(assignmentType)) {
    return res.status(400).json({ message: "Жөнөтүү түрүн тандаңыз." });
  }

  const recipient = db.users.find((user) => user.id === recipientId && user.status === "active");
  if (!recipient) {
    return res.status(404).json({ message: "Алуучу табылган жок." });
  }

  const createdAt = new Date().toISOString();
  const assignment = {
    id: createId("assignment"),
    senderId: req.user.id,
    recipientId,
    assignmentType,
    comment,
    dueDate,
    status: "sent",
    createdAt,
  };

  document.assignments = Array.isArray(document.assignments) ? document.assignments : [];
  document.assignments.unshift(assignment);
  document.updatedAt = createdAt;

  const assignmentTitle = assignmentType === "execution" ? "Аткаруу үчүн документ" : "Таанышуу үчүн документ";
  const dueText = dueDate ? ` Аткаруу мөөнөтү: ${formatDueDate(dueDate)}.` : "";
  db.notifications.unshift({
    id: createId("notif"),
    userId: recipientId,
    title: assignmentTitle,
    text: `${req.user.fullName} документ жөнөттү: ${document.title}.${dueText}`,
    targetPath: `/documents?document=${encodeURIComponent(document.id)}`,
    isRead: false,
    createdAt,
  });

  writeDb(db);
  appendAuditLog({
    userId: req.user.id,
    action: "Документ жөнөтүлдү",
    entityType: "document",
    entityId: document.id,
    req,
  });

  res.status(201).json({ document: decorateDocument(document, db.users) });
});

router.put("/:id/assignments/:assignmentId/status", authenticate, (req, res) => {
  const db = readDb();
  const document = db.documents.find((item) => item.id === req.params.id);

  if (!document) {
    return res.status(404).json({ message: "Документ табылган жок." });
  }

  const assignments = Array.isArray(document.assignments) ? document.assignments : [];
  const assignment = assignments.find((item) => item.id === req.params.assignmentId);

  if (!assignment) {
    return res.status(404).json({ message: "Тапшырма табылган жок." });
  }

  const canUpdate =
    assignment.recipientId === req.user.id ||
    assignment.senderId === req.user.id ||
    ["ADMIN", "DIRECTOR"].includes(req.user.roleCode);

  if (!canUpdate) {
    return res.status(403).json({ message: "Тапшырманы жаңыртууга укук жетишсиз." });
  }

  const status = String(req.body.status || "").trim();
  const comment = String(req.body.comment || "").trim();

  if (!ASSIGNMENT_STATUSES.includes(status)) {
    return res.status(400).json({ message: "Тапшырманын туура абалын тандаңыз." });
  }

  const now = new Date().toISOString();
  assignment.status = status;
  assignment.completedAt = status === "completed" ? now : assignment.completedAt || null;
  assignment.readAt = status === "read" || status === "completed" ? assignment.readAt || now : assignment.readAt || null;
  assignment.resultComment = comment || assignment.resultComment || "";
  document.updatedAt = now;

  if (assignment.senderId !== req.user.id) {
    db.notifications.unshift({
      id: createId("notif"),
      userId: assignment.senderId,
      title: status === "completed" ? "Документ аткарылды" : "Документ окулду",
      text:
        status === "completed"
          ? `${req.user.fullName} "${document.title}" документи боюнча тапшырманы аткарды.`
          : `${req.user.fullName} "${document.title}" документи менен таанышты.`,
      targetPath: `/documents?document=${encodeURIComponent(document.id)}`,
      isRead: false,
      createdAt: now,
    });
  }

  writeDb(db);
  appendAuditLog({
    userId: req.user.id,
    action: status === "completed" ? "Документ тапшырмасы аткарылды" : "Документ тапшырмасы окулду",
    entityType: "document-assignment",
    entityId: assignment.id,
    req,
  });

  res.json({ document: decorateDocument(document, db.users) });
});

function collectDocumentFileNames(document) {
  const official = getOfficialPdfRecord(document);
  return [
    document.filePath,
    document.officialDocument?.filePath,
    official?.filePath,
    ...(Array.isArray(document.files) ? document.files.map((file) => file.filePath) : []),
  ]
    .filter(Boolean)
    .map((filePath) => path.basename(String(filePath)));
}

router.delete("/:id", authenticate, (req, res) => {
  const db = readDb();
  const documentIndex = db.documents.findIndex((item) => item.id === req.params.id);

  if (documentIndex === -1) {
    return res.status(404).json({ message: "Документ табылган жок." });
  }

  const document = db.documents[documentIndex];
  const isManager = ["ADMIN", "DIRECTOR"].includes(req.user.roleCode);
  if (document.uploadedBy !== req.user.id && !isManager) {
    return res.status(403).json({ message: "Документти өчүрүүгө укук жетишсиз." });
  }

  // Authors may remove their own drafts, but approved or official documents stay in the archive.
  const isFinal = document.isOfficial || ["approved", "completed"].includes(getDocumentStatus(document));
  if (isFinal && !isManager) {
    return res.status(403).json({ message: "Бекитилген же расмий документти директор же администратор гана өчүрө алат." });
  }

  db.documents.splice(documentIndex, 1);
  writeDb(db);
  removeUnreferencedFiles(db, collectDocumentFileNames(document));

  appendAuditLog({
    userId: req.user.id,
    action: "Документ өчүрүлдү",
    entityType: "document",
    entityId: document.id,
    req,
  });

  res.json({ message: "Документ өчүрүлдү." });
});

router.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ message: "Документ файлын жүктөө мүмкүн болгон жок." });
  }

  if (error) {
    return res.status(400).json({ message: error.message || "Документти жүктөөдө ката кетти." });
  }

  return res.status(500).json({ message: "Ички сервердик ката." });
});

module.exports = router;
