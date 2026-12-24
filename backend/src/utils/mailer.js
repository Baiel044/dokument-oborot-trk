const { EMAIL_FROM, RESEND_API_KEY, RESEND_API_URL } = require("./config");

const SEND_TIMEOUT_MS = 15000;

function isEmailEnabled() {
  return Boolean(RESEND_API_KEY && EMAIL_FROM);
}

/** Sends a plain-text email through the Resend HTTPS API (Railway's Hobby plan blocks SMTP ports). */
async function sendEmail({ to, subject, text }) {
  const response = await fetch(`${RESEND_API_URL}/emails`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, text }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`the email service answered ${response.status}`);
  }
}

module.exports = { isEmailEnabled, sendEmail };
