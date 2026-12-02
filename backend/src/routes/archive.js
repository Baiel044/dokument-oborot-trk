const express = require("express");
const { authenticate } = require("../middleware/auth");
const { readDb } = require("../data/store");
const { buildArchive, canViewAllArchives, listArchivePeople } = require("../utils/archive");

const router = express.Router();

// Employees whose archives the leadership can open, with how much each one holds.
router.get("/people", authenticate, (req, res) => {
  if (!canViewAllArchives(req.user)) {
    return res.status(403).json({ message: "Кызматкерлердин архивин жетекчилик гана көрө алат." });
  }
  return res.json({ people: listArchivePeople(readDb()) });
});

// The caller's own archive, or (for the leadership) the archive of ?userId.
router.get("/", authenticate, (req, res) => {
  const userId = String(req.query.userId || req.user.id);
  if (userId !== req.user.id && !canViewAllArchives(req.user)) {
    return res.status(403).json({ message: "Башка кызматкердин архивин көрүүгө укук жок." });
  }
  const archive = buildArchive(readDb(), userId);
  if (!archive) {
    return res.status(404).json({ message: "Кызматкер табылган жок." });
  }
  return res.json(archive);
});

module.exports = router;
