const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { PDFDocument } = require("pdf-lib");
const { authenticate } = require("../middleware/auth");
const { removeUploadOnFailure } = require("../middleware/uploads");
const { appendAuditLog } = require("../data/store");
const { CUSTOM_TEMPLATE_DIR, getLetterheadTemplatePath } = require("../utils/letterhead");
const { isAllowedPdfFile } = require("../utils/uploadValidation");

const router = express.Router();

const letterheadTemplateStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(CUSTOM_TEMPLATE_DIR, { recursive: true });
    cb(null, CUSTOM_TEMPLATE_DIR);
  },
  // Written under a temporary name and swapped in only after it is verified to be a valid PDF.
  filename: (_req, _file, cb) => cb(null, `upload-${Date.now()}.pdf`),
});

const uploadLetterheadTemplate = multer({
  storage: letterheadTemplateStorage,
  fileFilter: (_req, file, cb) => {
    if (!isAllowedPdfFile(file)) {
      cb(new Error("Фирмалык бланктын шаблону PDF форматында болушу керек."));
      return;
    }

    cb(null, true);
  },
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

function getLetterheadTemplateInfo() {
  const templatePath = getLetterheadTemplatePath();
  if (!fs.existsSync(templatePath)) {
    return {
      exists: false,
      fileName: "letterhead-template.pdf",
      updatedAt: null,
      size: 0,
    };
  }

  const stats = fs.statSync(templatePath);
  return {
    exists: true,
    fileName: "letterhead-template.pdf",
    updatedAt: stats.mtime.toISOString(),
    size: stats.size,
  };
}

function canManageLetterheadTemplate(user) {
  return ["ADMIN", "DIRECTOR"].includes(user.roleCode);
}

function requireLetterheadTemplateManager(req, res, next) {
  if (!canManageLetterheadTemplate(req.user)) {
    return res.status(403).json({ message: "Фирмалык бланктын шаблонун жаңыртууга укук жетишсиз." });
  }

  return next();
}

router.get("/", authenticate, (req, res) => {
  if (!canManageLetterheadTemplate(req.user)) {
    return res.status(403).json({ message: "Фирмалык бланктын шаблонун көрүүгө укук жетишсиз." });
  }

  res.json({ template: getLetterheadTemplateInfo() });
});

router.get("/file", authenticate, requireLetterheadTemplateManager, (req, res) => {
  const templatePath = getLetterheadTemplatePath();
  if (!fs.existsSync(templatePath)) {
    return res.status(404).json({ message: "Фирмалык бланктын PDF шаблону жүктөлө элек." });
  }

  appendAuditLog({
    userId: req.user.id,
    action: "Фирмалык бланктын PDF шаблону ачылды",
    entityType: "letterhead-template",
    entityId: "letterhead-template.pdf",
    req,
  });

  res.setHeader("Content-Disposition", 'inline; filename="letterhead-template.pdf"');
  return res.sendFile(templatePath);
});

router.post(
  "/",
  authenticate,
  requireLetterheadTemplateManager,
  removeUploadOnFailure,
  uploadLetterheadTemplate.single("template"),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: "PDF-шаблонду жүктөңүз." });
    }

    try {
      await PDFDocument.load(fs.readFileSync(req.file.path));
    } catch (_error) {
      return res.status(400).json({ message: "Файл жарактуу PDF эмес же бузулган." });
    }
    fs.renameSync(req.file.path, path.join(CUSTOM_TEMPLATE_DIR, "letterhead-template.pdf"));

    appendAuditLog({
      userId: req.user.id,
      action: "Фирмалык бланктын PDF шаблону жаңыртылды",
      entityType: "letterhead-template",
      entityId: "letterhead-template.pdf",
      req,
    });

    res.json({ template: getLetterheadTemplateInfo() });
  }
);

module.exports = router;
