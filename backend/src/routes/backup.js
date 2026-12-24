const fs = require("fs");
const path = require("path");
const express = require("express");
const { authenticate, authorize } = require("../middleware/auth");
const { appendAuditLog, readDb, writeDb } = require("../data/store");
const { backupDatabase } = require("../data/backup");
const { DATA_DIR, UPLOAD_DIR } = require("../utils/config");
const { collegeDate } = require("../utils/deadlines");
const { getDataSizes, getDiskUsage } = require("../utils/diskUsage");
const { writeZip } = require("../utils/zipStream");

const router = express.Router();

/** Every file under `root`, named `prefix/relative/path` inside the archive. */
function listFiles(root, prefix) {
  if (!fs.existsSync(root)) {
    return [];
  }
  const entries = [];
  const walk = (directory) => {
    fs.readdirSync(directory, { withFileTypes: true }).forEach((item) => {
      const fullPath = path.join(directory, item.name);
      if (item.isDirectory()) {
        walk(fullPath);
      } else if (item.isFile()) {
        entries.push({ name: `${prefix}/${path.relative(root, fullPath).split(path.sep).join("/")}`, path: fullPath });
      }
    });
  };
  walk(root);
  return entries;
}

router.get("/", authenticate, authorize("ADMIN"), (_req, res) => {
  const status = readDb().backupStatus || {};
  res.json({ lastDownloadedAt: status.lastDownloadedAt || null });
});

// How full the server's disk is and what takes the space.
router.get("/storage", authenticate, authorize("ADMIN"), (_req, res) => {
  res.json({ ...getDiskUsage(), ...getDataSizes() });
});

/**
 * The whole system in one ZIP for an off-server copy: a fresh database snapshot, every uploaded
 * file and an uploaded letterhead. It holds personal data and password hashes, so it is for
 * administrators only and each download is written to the audit log.
 */
router.get("/download", authenticate, authorize("ADMIN"), async (req, res) => {
  let snapshot;
  try {
    snapshot = backupDatabase();
  } catch (error) {
    console.error("[backup] snapshot failed:", error.message);
    return res.status(500).json({ message: "Backup түзүлгөн жок. Бир аздан кийин кайра аракет кылыңыз." });
  }

  const entries = [
    { name: "eduflow.sqlite", path: snapshot },
    ...listFiles(UPLOAD_DIR, "uploads"),
    ...listFiles(path.join(DATA_DIR, "letterhead"), "letterhead"),
  ];

  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename="eduflow-backup-${collegeDate()}.zip"`);
  res.setHeader("Cache-Control", "no-store");

  try {
    await writeZip(res, entries);
    res.end();
  } catch (error) {
    console.error("[backup] download failed:", error.message);
    res.destroy(error);
    return undefined;
  }

  const db = readDb();
  db.backupStatus = { ...(db.backupStatus || {}), lastDownloadedAt: new Date().toISOString() };
  writeDb(db);
  appendAuditLog({
    userId: req.user.id,
    action: "Backup жүктөлүп алынды",
    entityType: "backup",
    entityId: path.basename(snapshot),
    req,
  });
  return undefined;
});

module.exports = router;
