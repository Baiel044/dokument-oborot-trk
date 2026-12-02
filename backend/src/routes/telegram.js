const express = require("express");
const { readDb, writeDb } = require("../data/store");
const { authenticate } = require("../middleware/auth");
const { TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME } = require("../utils/config");
const { botInfo, createLinkCode, unlink } = require("../utils/telegram");

const router = express.Router();

function botUsername() {
  return botInfo.username || TELEGRAM_BOT_USERNAME;
}

router.get("/", authenticate, (req, res) => {
  res.json({
    enabled: Boolean(TELEGRAM_BOT_TOKEN),
    linked: Boolean(req.user.telegramChatId),
    botUsername: botUsername(),
  });
});

// A one-time link that opens the bot with the user's code; the bot links the chat on /start.
router.post("/link", authenticate, (req, res) => {
  if (!TELEGRAM_BOT_TOKEN || !botUsername()) {
    return res.status(503).json({ message: "Telegram-бот азырынча туташтырыла элек. Администраторго кайрылыңыз." });
  }
  const db = readDb();
  const user = db.users.find((item) => item.id === req.user.id);
  const { code, expiresAt } = createLinkCode(user);
  writeDb(db);
  return res.status(201).json({ url: `https://t.me/${botUsername()}?start=${code}`, expiresAt });
});

router.delete("/link", authenticate, (req, res) => {
  const db = readDb();
  const user = db.users.find((item) => item.id === req.user.id);
  unlink(user);
  writeDb(db);
  return res.json({ linked: false });
});

module.exports = router;
