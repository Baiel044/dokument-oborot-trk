const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-telegram-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");
process.env.TELEGRAM_BOT_TOKEN = "test-token";
process.env.TELEGRAM_BOT_USERNAME = "eduflow_trk_bot";

const app = require("../src/app");
const store = require("../src/data/store");

let server;
let baseUrl;

async function call(method, url, { token, body } = {}) {
  const response = await fetch(baseUrl + url, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  store.closeStorage();
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

test("a user gets a one-time t.me link, sees the link status and can unlink", async () => {
  const token = (await call("POST", "/api/auth/login", { body: { username: "teacher", password: "teacher123" } })).data.token;

  assert.equal((await call("GET", "/api/telegram")).status, 401);
  const status = await call("GET", "/api/telegram", { token });
  assert.deepEqual(status.data, { enabled: true, linked: false, twoFactorEnabled: false, botUsername: "eduflow_trk_bot" });

  const link = await call("POST", "/api/telegram/link", { token });
  assert.equal(link.status, 201);
  assert.match(link.data.url, /^https:\/\/t\.me\/eduflow_trk_bot\?start=[0-9a-f]{16}$/);

  // The bot links the chat when the code comes back through /start.
  const db = store.readDb();
  const teacher = db.users.find((user) => user.username === "teacher");
  assert.equal(teacher.telegramLinkCode, link.data.url.split("=")[1]);
  teacher.telegramChatId = 555;
  store.writeDb(db);

  const me = await call("GET", "/api/auth/me", { token });
  assert.equal(me.data.user.telegramLinked, true);
  assert.equal(me.data.user.telegramChatId, undefined, "the chat id is never sent to the browser");

  const unlinked = await call("DELETE", "/api/telegram/link", { token });
  assert.equal(unlinked.status, 200);
  assert.equal((await call("GET", "/api/telegram", { token })).data.linked, false);
});
