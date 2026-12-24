const http = require("http");
const app = require("./app");
const { attachMessagesWebSocket } = require("./realtime/messagesSocket");
const { scheduleBackups } = require("./data/backup");
const { closeStorage, createId, readDb, removeAuditLogsBefore, writeDb } = require("./data/store");
const { scheduleMaintenance } = require("./utils/maintenance");
const { scheduleReminders } = require("./utils/reminders");
const { onNewNotification } = require("./realtime/notificationsHub");
const { botInfo, createApiCaller, createTelegramBot } = require("./utils/telegram");
const { HOST, PORT, PUBLIC_SITE_URL, TELEGRAM_API_URL, TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME } = require(
  "./utils/config"
);

const server = http.createServer(app);

attachMessagesWebSocket(server);

server.listen(PORT, HOST, () => {
  console.log(`Server started on http://${HOST}:${PORT}`);
  console.log(`Local access: http://localhost:${PORT}`);
  scheduleBackups();
  scheduleReminders({ readDb, writeDb, createId });
  scheduleMaintenance({ readDb, writeDb, createId, removeAuditLogsBefore });
  startTelegramBot();
});

function startTelegramBot() {
  if (!TELEGRAM_BOT_TOKEN) {
    console.log("[telegram] TELEGRAM_BOT_TOKEN is not set, the bot is off.");
    return;
  }
  botInfo.username = TELEGRAM_BOT_USERNAME;
  const bot = createTelegramBot({
    callApi: createApiCaller(TELEGRAM_BOT_TOKEN, TELEGRAM_API_URL),
    storage: { readDb, writeDb },
    siteUrl: PUBLIC_SITE_URL,
  });
  // Every notification saved in the app is also sent to the user's Telegram.
  onNewNotification((notification) => {
    bot.forwardNotification(notification).catch((error) => console.error("[telegram]", error.message));
  });
  bot.start();
}

function shutdown(signal) {
  console.log(`${signal} received, closing server...`);
  server.close(() => {
    closeStorage();
    process.exit(0);
  });
  setTimeout(() => {
    closeStorage();
    process.exit(0);
  }, 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
