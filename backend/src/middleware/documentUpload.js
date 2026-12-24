const path = require("path");
const multer = require("multer");
const { UPLOAD_DIR } = require("../utils/config");
const { isAllowedDocumentFile, verifyUploadContent } = require("../utils/uploadValidation");
const { removeUploadOnFailure } = require("./uploads");

function buildSafeFileName(originalName) {
  const extension = path.extname(originalName).toLowerCase();
  const baseName = path.basename(originalName, extension);
  const safeBaseName = baseName
    .normalize("NFKD")
    .replace(/[^\x00-\x7F]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

  return `${Date.now()}-${safeBaseName || "document"}${extension}`;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    cb(null, buildSafeFileName(file.originalname));
  },
});

const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    if (!isAllowedDocumentFile(file)) {
      cb(new Error("PDF, Word жана Excel файлдары гана уруксат берилет."));
      return;
    }

    cb(null, true);
  },
  limits: {
    fileSize: 15 * 1024 * 1024,
  },
});

/**
 * Stores one PDF, Word or Excel file of a form field, checks its content, and deletes it again if the
 * request fails. Check the user's permission before this middleware.
 */
function uploadDocumentFile(fieldName) {
  return [removeUploadOnFailure, upload.single(fieldName), verifyUploadContent];
}

module.exports = { uploadDocumentFile };
