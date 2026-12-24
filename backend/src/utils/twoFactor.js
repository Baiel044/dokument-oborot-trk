const crypto = require("crypto");
const { TELEGRAM_API_URL, TELEGRAM_BOT_TOKEN } = require("./config");
const { createApiCaller } = require("./telegram");

const CODE_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS_PER_CODE = 5;
// Someone who knows the password still gets only a few codes to guess, and the user only a few messages.
const MAX_CODES_PER_WINDOW = 5;
const WINDOW_MS = 15 * 60 * 1000;

// Codes live in memory: they are short-lived, and after a restart the user simply signs in again.
const challenges = new Map();
const sentAt = new Map();

const callApi = TELEGRAM_BOT_TOKEN ? createApiCaller(TELEGRAM_BOT_TOKEN, TELEGRAM_API_URL) : null;

function sendToUser(user, text) {
  return callApi("sendMessage", { chat_id: user.telegramChatId, text }, { signal: AbortSignal.timeout(10_000) });
}

/** Without a bot token codes cannot be sent, so the second step is off for everyone (also the way out of a lockout). */
function isTwoFactorRequired(user) {
  return Boolean(callApi && user.twoFactorEnabled && user.telegramChatId);
}

function hashCode(id, code) {
  return crypto.createHash("sha256").update(`${id}:${code}`).digest();
}

function removeExpired(now) {
  challenges.forEach((challenge, id) => {
    if (challenge.expiresAt <= now) challenges.delete(id);
  });
  sentAt.forEach((times, userId) => {
    const recent = times.filter((time) => time > now - WINDOW_MS);
    if (recent.length) sentAt.set(userId, recent);
    else sentAt.delete(userId);
  });
}

/** Sends a fresh code to the user's Telegram. Returns the challenge id, or null when too many were sent. */
async function startChallenge(user, now = Date.now()) {
  removeExpired(now);
  const times = sentAt.get(user.id) || [];
  if (times.length >= MAX_CODES_PER_WINDOW) {
    return null;
  }
  sentAt.set(user.id, [...times, now]);

  // Only the newest code works.
  challenges.forEach((challenge, id) => {
    if (challenge.userId === user.id) challenges.delete(id);
  });
  const id = crypto.randomBytes(24).toString("hex");
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  challenges.set(id, {
    userId: user.id,
    // A password changed in the meantime cancels the sign-in.
    passwordHash: user.passwordHash,
    codeHash: hashCode(id, code),
    attempts: 0,
    expiresAt: now + CODE_TTL_MS,
  });

  try {
    await sendToUser(
      user,
      `🔐 EduFlow TRK системасына кирүү коду: ${code}\n\nКод 5 мүнөт жарактуу. Аны эч кимге айтпаңыз. Эгер сиз кирбей жатсаңыз, сырсөзүңүздү дароо алмаштырыңыз.`
    );
  } catch (error) {
    challenges.delete(id);
    throw error;
  }
  return id;
}

/** Checks a code; a correct one works once. Returns { userId, passwordHash } or null. */
function finishChallenge(id, code, now = Date.now()) {
  const challenge = typeof id === "string" ? challenges.get(id) : null;
  if (!challenge || challenge.expiresAt <= now) {
    return null;
  }

  challenge.attempts += 1;
  const isCorrect = crypto.timingSafeEqual(challenge.codeHash, hashCode(id, String(code || "").trim()));
  if (isCorrect || challenge.attempts >= MAX_ATTEMPTS_PER_CODE) {
    challenges.delete(id);
  }
  return isCorrect ? { userId: challenge.userId, passwordHash: challenge.passwordHash } : null;
}

module.exports = { finishChallenge, isTwoFactorRequired, sendToUser, startChallenge };
