const crypto = require("crypto");

const RESET_TOKEN_TTL_MINUTES = 30;

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

/** Gives the user a one-time token. Only its hash is stored, so a leaked backup cannot reset passwords. */
function createResetToken(user, now = new Date()) {
  const token = crypto.randomBytes(32).toString("hex");
  user.passwordResetHash = hashToken(token);
  user.passwordResetExpiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000).toISOString();
  return token;
}

function clearResetToken(user) {
  delete user.passwordResetHash;
  delete user.passwordResetExpiresAt;
}

function findUserByResetToken(users, token, now = new Date()) {
  if (typeof token !== "string" || !token) {
    return null;
  }
  const hash = hashToken(token);
  return (
    users.find(
      (user) =>
        user.status === "active" &&
        user.passwordResetHash === hash &&
        Date.parse(user.passwordResetExpiresAt) > now.getTime()
    ) || null
  );
}

module.exports = { RESET_TOKEN_TTL_MINUTES, clearResetToken, createResetToken, findUserByResetToken };
