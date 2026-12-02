const test = require("node:test");
const assert = require("node:assert/strict");
const { createTelegramBot, createLinkCode } = require("../src/utils/telegram");

function setup() {
  const db = {
    users: [
      { id: "u_t", fullName: "Бактыбек уулу Байэл", status: "active" },
      { id: "u_b", fullName: "Бөгөттөлгөн", status: "blocked", telegramChatId: 999 },
    ],
  };
  const calls = [];
  const replies = { sendMessage: { ok: true } };
  const bot = createTelegramBot({
    siteUrl: "https://iwin.edu.kg",
    storage: { readDb: () => db, writeDb: () => {} },
    callApi: async (method, params) => {
      calls.push({ method, params });
      const reply = replies[method] || { ok: true, result: [] };
      if (!reply.ok) {
        const error = new Error(reply.description);
        error.code = reply.error_code;
        throw error;
      }
      return reply.result;
    },
  });
  return { db, calls, replies, bot };
}

const start = (chatId, text) => ({ update_id: 1, message: { chat: { id: chatId }, text } });

test("a one-time code links a Telegram chat to the user and then stops working", async () => {
  const { db, calls, bot } = setup();
  const { code, expiresAt } = createLinkCode(db.users[0], new Date("2026-12-02T05:00:00Z"));
  assert.match(code, /^[0-9a-f]{16}$/);
  assert.equal(expiresAt, "2026-12-02T05:15:00.000Z");

  await bot.handleUpdate(start(555, `/start ${code}`), new Date("2026-12-02T05:10:00Z"));
  assert.equal(db.users[0].telegramChatId, 555);
  assert.equal(db.users[0].telegramLinkCode, undefined, "the code is used up");
  assert.match(calls.at(-1).params.text, /туташ/i);

  await bot.handleUpdate(start(777, `/start ${code}`), new Date("2026-12-02T05:11:00Z"));
  assert.equal(db.users[0].telegramChatId, 555, "a used code links nothing");
  assert.match(calls.at(-1).params.text, /туура эмес/i);
});

test("an expired code is refused", async () => {
  const { db, bot } = setup();
  const { code } = createLinkCode(db.users[0], new Date("2026-12-02T05:00:00Z"));
  await bot.handleUpdate(start(555, `/start ${code}`), new Date("2026-12-02T05:16:00Z"));
  assert.equal(db.users[0].telegramChatId, undefined);
});

test("notifications go to the linked chat with a link to the page; /stop unlinks", async () => {
  const { db, calls, bot } = setup();
  db.users[0].telegramChatId = 555;
  await bot.forwardNotification({ id: "n1", userId: "u_t", title: "Мөөнөтү өтүп кетти", text: "Тапшырма кечигүүдө.", targetPath: "/documents?document=doc_1" });
  const sent = calls.at(-1);
  assert.equal(sent.method, "sendMessage");
  assert.equal(sent.params.chat_id, 555);
  assert.match(sent.params.text, /Мөөнөтү өтүп кетти/);
  assert.match(sent.params.text, /https:\/\/iwin\.edu\.kg\/documents\?document=doc_1/);

  await bot.handleUpdate(start(555, "/stop"));
  assert.equal(db.users[0].telegramChatId, undefined);
});

test("blocked users and users without Telegram get nothing; a chat that blocked the bot is unlinked", async () => {
  const { db, calls, replies, bot } = setup();
  await bot.forwardNotification({ userId: "u_b", title: "x", text: "y" });
  await bot.forwardNotification({ userId: "u_t", title: "x", text: "y" });
  assert.equal(calls.length, 0);

  db.users[0].telegramChatId = 555;
  replies.sendMessage = { ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" };
  await bot.forwardNotification({ userId: "u_t", title: "x", text: "y" });
  assert.equal(db.users[0].telegramChatId, undefined);
});
