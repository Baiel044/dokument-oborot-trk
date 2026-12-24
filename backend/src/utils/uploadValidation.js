const fs = require("fs");
const path = require("path");

const DOCUMENT_MIME_TYPES_BY_EXTENSION = {
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ".xls": ["application/vnd.ms-excel"],
  ".xlsx": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
};

const DOCUMENT_EXTENSIONS = Object.keys(DOCUMENT_MIME_TYPES_BY_EXTENSION);

function isAllowedDocumentFile(file) {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const allowedMimeTypes = DOCUMENT_MIME_TYPES_BY_EXTENSION[extension] || [];
  return allowedMimeTypes.includes(file.mimetype);
}

function isAllowedPdfFile(file) {
  const extension = path.extname(file.originalname || "").toLowerCase();
  return extension === ".pdf" && file.mimetype === "application/pdf";
}

const OLE_SIGNATURE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

const startsWith = (content, signature) => content.subarray(0, signature.length).equals(signature);
// PDF readers accept a few bytes (a BOM, a mail header) before the marker.
const isPdf = (content) => content.subarray(0, 1024).includes("%PDF-");
const isOle = (content) => startsWith(content, OLE_SIGNATURE);
const isRtf = (content) => startsWith(content, Buffer.from("{\\rtf"));
// File names inside a ZIP are never compressed, so the Office part names can be searched directly.
const isOfficeZip = (content, folder) =>
  startsWith(content, ZIP_SIGNATURE) && content.includes("[Content_Types].xml") && content.includes(folder);
const isWordZip = (content) => isOfficeZip(content, "word/");
const isExcelZip = (content) => isOfficeZip(content, "xl/");
const isJpeg = (content) => startsWith(content, JPEG_SIGNATURE);

// Word and Excel also open an old-format name with new-format content, and keep
// password-protected .docx/.xlsx files in an OLE container, so both are accepted.
const CONTENT_CHECKS_BY_EXTENSION = {
  ".pdf": isPdf,
  ".doc": (content) => isOle(content) || isRtf(content) || isWordZip(content),
  ".docx": (content) => isWordZip(content) || isOle(content),
  ".xls": (content) => isOle(content) || isExcelZip(content),
  ".xlsx": (content) => isExcelZip(content) || isOle(content),
  ".jpg": isJpeg,
  ".jpeg": isJpeg,
  ".png": (content) => startsWith(content, PNG_SIGNATURE),
  ".webp": (content) =>
    content.toString("latin1", 0, 4) === "RIFF" && content.toString("latin1", 8, 12) === "WEBP",
};

/** Whether the bytes really are of the type the file name claims. */
function matchesFileExtension(content, fileName) {
  const check = CONTENT_CHECKS_BY_EXTENSION[path.extname(fileName || "").toLowerCase()];
  return Boolean(check && check(content));
}

/**
 * Rejects an upload whose content does not match its extension: the MIME type multer sees is only
 * what the browser claims. Register it after multer; removeUploadOnFailure then deletes the file.
 */
async function verifyUploadContent(req, res, next) {
  if (!req.file) {
    return next();
  }

  try {
    const content = await fs.promises.readFile(req.file.path);
    if (matchesFileExtension(content, req.file.originalname)) {
      return next();
    }
  } catch (error) {
    return next(error);
  }
  return res.status(400).json({ message: "Файлдын мазмуну анын түрүнө дал келбейт же файл бузулган." });
}

module.exports = {
  DOCUMENT_EXTENSIONS,
  matchesFileExtension,
  verifyUploadContent,
  isAllowedDocumentFile,
  isAllowedPdfFile,
};
