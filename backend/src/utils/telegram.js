const crypto = require("crypto");

const LINK_CODE_TTL_MS = 15 * 60 * 1000;
const POLL_TIMEOUT_SECONDS = 25;
const RETRY_DELAY_MS = 5000;

// Filled in from the bot's own profile when it starts, unless TELEGRAM_BOT_USERNAME is set.
const botInfo = { username: "" };

/** A one-time code the user sends to the bot (via a t.me link) to link their chat. */
function createLinkCode(user, now = new Date()) {
  const code = crypto.randomBytes(8).toString("hex");
  const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS).toISOString();
  user.telegramLinkCode = code;
  user.telegramLinkExpiresAt = expiresAt;
  return { code, expiresAt };
}

/** Without a chat there is nowhere to send sign-in codes, so the second step goes off together with it. */
function unlink(user) {
  delete user.telegramChatId;
  delete user.twoFactorEnabled;
  delete user.telegramLinkCode;
  delete user.telegramLinkExpiresAt;
}

/** Calls the Bot API; throws with the API's error code (403 when the user blocked the bot). */
function createApiCaller(token, apiUrl = "https://api.telegram.org") {
  return async (method, params = {}, { signal } = {}) => {
    const response = await fetch(`${apiUrl}/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal,
    });
    const data = await response.json();
    if (!data.ok) {
      const error = new Error(data.description || `Telegram ${method} failed`);
      error.code = data.error_code;
      throw error;
    }
    return data.result;
  };
}

/**
 * The notification bot: links chats through /start <code>, unlinks with /stop, and sends every
 * new notification of a linked, active user to their chat with a link to the page it is about.
 */
function createTelegramBot({ callApi, storage, siteUrl }) {
  let running = false;
  let controller = null;

  async function reply(chatId, text) {
    try {
      await callApi("sendMessage", { chat_id: chatId, text });
    } catch (error) {
      console.error("[telegram] reply failed:", error.message);
    }
  }

  async function handleUpdate(update, now = new Date()) {
    const message = update?.message;
    const chatId = message?.chat?.id;
    const text = String(message?.text || "").trim();
    if (!chatId || !text.startsWith("/")) {
      return;
    }
    const [command, argument = ""] = text.split(/\s+/);
    const db = storage.readDb();

    if (command === "/stop") {
      const linked = db.users.filter((user) => user.telegramChatId === chatId);
      linked.forEach(unlink);
      if (linked.length) {
        storage.writeDb(db);
      }
      await reply(chatId, "Билдирмелер жана эки баскычтуу кирүү өчүрүлдү. Кайра туташуу үчүн сайттагы Профиль бөлүмүн колдонуңуз.");
      return;
    }

    if (command !== "/start") {
      return;
    }
    if (!argument) {
      await reply(
        chatId,
        "Салам! Бул EduFlow TRK системасынын билдирмелер боту. Туташуу үчүн сайттагы Профиль → Telegram бөлүмүндөгү баскычты басыңыз."
      );
      return;
    }

    const user = db.users.find(
      (item) =>
        item.status === "active" &&
        item.telegramLinkCode &&
        item.telegramLinkCode === argument &&
        Date.parse(item.telegramLinkExpiresAt) > now.getTime()
    );
    if (!user) {
      await reply(chatId, "Код туура эмес же мөөнөтү өтүп кеткен. Сайттагы Профиль бөлүмүнөн жаңы шилтеме алыңыз.");
      return;
    }

    // One chat belongs to one account.
    db.users.filter((item) => item.telegramChatId === chatId).forEach(unlink);
    delete user.telegramLinkCode;
    delete user.telegramLinkExpiresAt;
    user.telegramChatId = chatId;
    storage.writeDb(db);
    await reply(
      chatId,
      `Сиз EduFlow TRK системасына туташтыңыз: ${user.fullName}. Мындан ары билдирмелер ушул жерге келет. Өчүрүү үчүн /stop жазыңыз.`
    );
  }

  async function forwardNotification(notification) {
    const db = storage.readDb();
    const user = db.users.find((item) => item.id === notification?.userId);
    if (!user || user.status !== "active" || !user.telegramChatId) {
      return;
    }
    const link = notification.targetPath ? `\n\n${siteUrl}${notification.targetPath}` : "";
    try {
      await callApi("sendMessage", {
        chat_id: user.telegramChatId,
        text: `🔔 ${notification.title}\n${notification.text || ""}${link}`,
        disable_web_page_preview: true,
      });
    } catch (error) {
      // With two-step sign-in on, the chat is kept: blocking the bot must not quietly turn the protection off.
      if (error.code === 403 && !user.twoFactorEnabled) {
        // The user blocked the bot or deleted the chat: stop sending there.
        unlink(user);
        storage.writeDb(db);
        return;
      }
      console.error("[telegram] send failed:", error.message);
    }
  }

  async function poll() {
    let offset = 0;
    while (running) {
      try {
        controller = new AbortController();
        const updates = await callApi(
          "getUpdates",
          { offset, timeout: POLL_TIMEOUT_SECONDS, allowed_updates: ["message"] },
          { signal: controller.signal }
        );
        for (const update of updates) {
          offset = update.update_id + 1;
          await handleUpdate(update).catch((error) => console.error("[telegram] update failed:", error.message));
        }
      } catch (error) {
        if (!running) {
          return;
        }
        console.error("[telegram] polling failed:", error.message);
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS).unref());
      }
    }
  }

  async function start() {
    running = true;
    try {
      const me = await callApi("getMe");
      botInfo.username = botInfo.username || me.username || "";
      // Long polling does not work while a webhook is set.
      await callApi("deleteWebhook");
    } catch (error) {
      console.error("[telegram] start failed:", error.message);
    }
    console.log(`[telegram] bot @${botInfo.username || "?"} is listening`);
    poll();
  }

  function stop() {
    running = false;
    controller?.abort();
  }

  return { forwardNotification, handleUpdate, start, stop };
}

module.exports = { botInfo, createApiCaller, createLinkCode, createTelegramBot, unlink };
