const fs = require("fs");
const path = require("path");

const { appendAuditLog, createId } = require("../data/store");
const { UPLOAD_DIR } = require("./config");
const { OFFICIAL_PDF_LAYOUT_VERSION, generateOfficialDocumentPdf } = require("./letterheadDocumentPdf");
const { getDocumentStatus } = require("./documentWorkflow");

function getOfficialPdfRecord(document) {
  if (typeof document.officialPdf === "string") {
    return {
      filePath: document.officialPdf,
      fileName: path.basename(document.officialPdf),
      originalTitle: document.title ? `${document.title}.pdf` : "official-document.pdf",
      mimeType: "application/pdf",
      isOfficial: true,
      documentNumber: document.documentNumber || null,
    };
  }

  return document.officialPdf || null;
}

/** The record itself if its file is still on the disk, otherwise null. */
function ifFileExists(record) {
  if (!record?.filePath) {
    return null;
  }

  return fs.existsSync(path.join(UPLOAD_DIR, path.basename(record.filePath))) ? record : null;
}

function getUsableOfficialPdf(document) {
  return ifFileExists(getOfficialPdfRecord(document));
}

/** The PDF made when the director signed the request this document comes from. */
function getUsableRequestLetter(document) {
  return document.sourceRequestId ? ifFileExists(document.officialDocument) : null;
}

/** PDFs made with an older layout are regenerated instead of being served again. */
function isOfficialPdfCurrent(officialPdf) {
  return Number(officialPdf?.layoutVersion || 1) >= OFFICIAL_PDF_LAYOUT_VERSION;
}

function buildOfficialPdfResponse(officialPdf) {
  if (!officialPdf) {
    return null;
  }

  const fileName = officialPdf.fileName || path.basename(officialPdf.filePath || "");
  return {
    ...officialPdf,
    fileName,
    downloadPath: fileName ? `/api/files/${fileName}` : "",
  };
}

function addOfficialPdfNotification(db, req, document, createdAt) {
  if (!document.uploadedBy || document.uploadedBy === req.user.id) {
    return;
  }

  db.notifications.unshift({
    id: createId("notif"),
    userId: document.uploadedBy,
    title: "Расмий PDF даяр",
    text: `"${document.title || document.fileName || document.documentNumber || document.id}" документи үчүн расмий PDF түзүлдү.`,
    targetPath: `/documents?document=${encodeURIComponent(document.id)}`,
    isRead: false,
    createdAt,
  });
}

async function attachOfficialPdfToDocument(db, req, document) {
  const existingOfficialPdf = getUsableOfficialPdf(document);
  if (existingOfficialPdf && isOfficialPdfCurrent(existingOfficialPdf)) {
    return {
      officialPdf: existingOfficialPdf,
      generated: false,
      reused: true,
    };
  }

  const author = db.users.find((user) => user.id === document.uploadedBy) || null;
  const director =
    db.users.find((user) => user.id === document.approvedBy) ||
    (req.user.roleCode === "DIRECTOR" ? req.user : null);
  const now = new Date().toISOString();
  const officialPdf = await generateOfficialDocumentPdf({
    document: {
      ...document,
      status: getDocumentStatus(document),
      routeHistory: Array.isArray(document.routeHistory) ? document.routeHistory : [],
    },
    author,
    director,
  });

  document.officialPdf = officialPdf;
  document.isOfficial = true;
  document.officialPdfGeneratedAt = officialPdf.generatedAt;
  document.updatedAt = now;
  addOfficialPdfNotification(db, req, document, now);

  return {
    officialPdf,
    generated: true,
    reused: false,
  };
}

function appendOfficialPdfAudit(req, document, officialPdf, metadata = {}) {
  appendAuditLog({
    userId: req.user.id,
    action: "Official document PDF generated",
    entityType: "document",
    entityId: document.id,
    req,
    metadata: {
      fileName: officialPdf.fileName,
      filePath: officialPdf.filePath,
      documentNumber: officialPdf.documentNumber || "without-number",
      ...metadata,
    },
  });
}

module.exports = {
  appendOfficialPdfAudit,
  attachOfficialPdfToDocument,
  buildOfficialPdfResponse,
  getOfficialPdfRecord,
  getUsableOfficialPdf,
  getUsableRequestLetter,
  isOfficialPdfCurrent,
};
