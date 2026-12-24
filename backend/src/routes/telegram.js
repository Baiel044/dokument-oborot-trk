const express = require("express");
const { appendAuditLog, readDb, writeDb } = require("../data/store");
const { authenticate } = require("../middleware/auth");
const { comparePassword } = require("../utils/auth");
const { sendToUser } = require("../utils/twoFactor");
const { TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME } = require("../utils/config");
const { botInfo, createLinkCode, unlink } = require("../utils/telegram");

const router = express.Router();
const TURN_OFF_FIRST = "Адегенде эки баскычтуу кирүүнү өчүрүңүз.";

function botUsername() {
  return botInfo.username || TELEGRAM_BOT_USERNAME;
}

router.get("/", authenticate, (req, res) => {
  res.json({
    enabled: Boolean(TELEGRAM_BOT_TOKEN),
    linked: Boolean(req.user.telegramChatId),
    twoFactorEnabled: Boolean(req.user.twoFactorEnabled),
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
  if (user.twoFactorEnabled) {
    // A stolen session must not move the sign-in codes to another chat.
    return res.status(409).json({ message: TURN_OFF_FIRST });
  }
  const { code, expiresAt } = createLinkCode(user);
  writeDb(db);
  return res.status(201).json({ url: `https://t.me/${botUsername()}?start=${code}`, expiresAt });
});

router.delete("/link", authenticate, (req, res) => {
  const db = readDb();
  const user = db.users.find((item) => item.id === req.user.id);
  if (user.twoFactorEnabled) {
    return res.status(409).json({ message: TURN_OFF_FIRST });
  }
  unlink(user);
  writeDb(db);
  return res.json({ linked: false });
});

// Turning the second sign-in step on or off needs the password, so an open session is not enough.
router.put("/two-factor", authenticate, async (req, res) => {
  const enabled = req.body.enabled === true;
  if (!(await comparePassword(String(req.body.password || ""), req.user.passwordHash))) {
    return res.status(400).json({ message: "Сырсөз туура эмес." });
  }

  if (enabled) {
    if (!TELEGRAM_BOT_TOKEN || !req.user.telegramChatId) {
      return res.status(400).json({ message: "Адегенде Telegram'ды туташтырыңыз." });
    }
    try {
      await sendToUser(req.user, "✅ Эки баскычтуу кирүү күйгүзүлдү. Мындан ары системага кирүү коду ушул жерге келет.");
    } catch (error) {
      console.error("[two-factor] test message failed:", error.message);
      return res.status(503).json({ message: "Telegram'га кабар жетпей жатат. Ботту бөгөттөбөгөнүңүздү текшериңиз." });
    }
  }

  const db = readDb();
  const user = db.users.find((item) => item.id === req.user.id);
  if (enabled) {
    user.twoFactorEnabled = true;
    // An unused link must not be able to move the codes to another chat.
    delete user.telegramLinkCode;
    delete user.telegramLinkExpiresAt;
  } else {
    delete user.twoFactorEnabled;
  }
  writeDb(db);
  appendAuditLog({
    userId: user.id,
    action: enabled ? "Эки баскычтуу кирүү күйгүзүлдү" : "Эки баскычтуу кирүү өчүрүлдү",
    entityType: "user",
    entityId: user.id,
    req,
  });
  return res.json({ twoFactorEnabled: enabled });
});

module.exports = router;
