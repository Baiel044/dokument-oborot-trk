const fs = require("fs");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const path = require("path");
const { ensureStorage } = require("./data/store");
const { CORS_ORIGIN, FRONTEND_DIST_DIR, IS_PRODUCTION, TRUST_PROXY, UPLOAD_DIR } = require("./utils/config");
const {
  loginLimiter,
  passwordResetConfirmLimiter,
  passwordResetLimiter,
  registrationLimiter,
  verificationLimiter,
} = require("./middleware/rateLimits");

const authRoutes = require("./routes/auth");
const usersRoutes = require("./routes/users");
const messagesRoutes = require("./routes/messages");
const requestsRoutes = require("./routes/requests");
const documentsRoutes = require("./routes/documents");
const notificationsRoutes = require("./routes/notifications");
const dashboardRoutes = require("./routes/dashboard");
const metaRoutes = require("./routes/meta");
const reportsRoutes = require("./routes/reports");
const auditRoutes = require("./routes/audit");
const filesRoutes = require("./routes/files");
const verifyRoutes = require("./routes/verify");
const telegramRoutes = require("./routes/telegram");
const backupRoutes = require("./routes/backup");
const archiveRoutes = require("./routes/archive");

ensureStorage();

const app = express();
if (TRUST_PROXY) {
  app.set("trust proxy", /^\d+$/.test(TRUST_PROXY) ? Number(TRUST_PROXY) : TRUST_PROXY);
}
const frontendIndexPath = path.join(FRONTEND_DIST_DIR, "index.html");
const hasFrontendBuild = fs.existsSync(frontendIndexPath);

function isLocalNetworkOrigin(origin) {
  try {
    const { hostname } = new URL(origin);
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
      return true;
    }

    // Other machines on the local network are trusted only in development.
    if (IS_PRODUCTION) {
      return false;
    }

    return (
      hostname.startsWith("192.168.") ||
      hostname.startsWith("10.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
    );
  } catch (_error) {
    return false;
  }
}

function buildCorsOptions() {
  if (!CORS_ORIGIN || CORS_ORIGIN === "*") {
    return { origin: true };
  }

  const allowedOrigins = CORS_ORIGIN.split(",")
    .map((item) => item.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  // "https://*.vercel.app" style entries allow any subdomain (e.g. Vercel preview deployments).
  const isAllowedOrigin = (origin) =>
    allowedOrigins.some((allowed) => {
      if (!allowed.includes("*")) {
        return allowed === origin;
      }
      const escaped = allowed.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
      return new RegExp(`^${escaped.join("[a-z0-9-]+")}$`, "i").test(origin);
    });

  return {
    origin(origin, callback) {
      if (!origin || isAllowedOrigin(origin) || isLocalNetworkOrigin(origin)) {
        callback(null, true);
        return;
      }

      // No CORS headers: the browser blocks the response for unknown sites.
      callback(null, false);
    },
  };
}

app.use(
  helmet({
    // The API returns JSON; the optional built frontend loads Google Fonts, so no CSP here.
    contentSecurityPolicy: false,
    // Avatars and files are requested from the Vercel site, a different origin.
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(cors(buildCorsOptions()));
app.use(express.json());
app.use("/uploads", (_req, res) => {
  res.status(404).json({ message: "Files are available only through protected API routes." });
});
app.use("/api/meta", metaRoutes);
app.use("/api/verify", verificationLimiter, verifyRoutes);
app.use("/api/auth/login", loginLimiter);
app.use("/api/auth/register", registrationLimiter);
app.use("/api/auth/forgot-password", passwordResetLimiter);
app.use("/api/auth/reset-password", passwordResetConfirmLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/messages", messagesRoutes);
app.use("/api/requests", requestsRoutes);
app.use("/api/applications", requestsRoutes);
app.use("/api/documents", documentsRoutes);
app.use("/api/files", filesRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/telegram", telegramRoutes);
app.use("/api/admin/backup", backupRoutes);
app.use("/api/archive", archiveRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/audit-logs", auditRoutes);
app.use("/api/activity-log", auditRoutes);

if (hasFrontendBuild) {
  app.use(express.static(FRONTEND_DIST_DIR));
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("*", (req, res) => {
  if (req.path.startsWith("/api")) {
    res.status(404).json({ message: "API route not found" });
    return;
  }

  if (hasFrontendBuild) {
    res.sendFile(frontendIndexPath);
    return;
  }

  res.json({
    name: "Document Workflow API",
    version: "1.0.0",
    uploads: path.relative(process.cwd(), UPLOAD_DIR),
    frontendBuild: false,
  });
});

module.exports = app;
