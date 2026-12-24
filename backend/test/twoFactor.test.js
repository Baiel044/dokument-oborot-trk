const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-2fa-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");
process.env.TELEGRAM_BOT_TOKEN = "test-token";
process.env.TELEGRAM_BOT_USERNAME = "eduflow_trk_bot";

const sent = [];
let telegramFails = false;
let telegram;
let server;
let store;
let twoFactor;
let baseUrl;
const listen = (item) => new Promise((resolve) => item.listen(0, "127.0.0.1", resolve));

before(async () => {
  telegram = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      if (!telegramFails) sent.push(JSON.parse(body));
      res.end(JSON.stringify(telegramFails ? { ok: false, error_code: 403, description: "blocked" } : { ok: true }));
    });
  });
  await listen(telegram);
  process.env.TELEGRAM_API_URL = `http://127.0.0.1:${telegram.address().port}`;
  store = require("../src/data/store");
  twoFactor = require("../src/utils/twoFactor");
  server = http.createServer(require("../src/app"));
  await listen(server);
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const item of [server, telegram]) {
    item.closeAllConnections();
    await new Promise((resolve) => item.close(resolve));
  }
  store.closeStorage();
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

async function call(method, url, { token, body } = {}) {
  const response = await fetch(baseUrl + url, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

const login = (username, password) => call("POST", "/api/auth/login", { body: { username, password } });
const verify = (challengeId, code) => call("POST", "/api/auth/login/verify", { body: { challengeId, code } });
const lastCode = () => sent.at(-1).text.match(/\d{6}/)[0];
const wrong = (code) => (code === "000000" ? "111111" : "000000");

function editUser(username, change) {
  const db = store.readDb();
  change(db.users.find((user) => user.username === username));
  store.writeDb(db);
}

test("the second step is turned on with the password, then every sign-in needs the code", async () => {
  const { token } = (await login("director", "director123")).data;
  const turnOn = (password) => call("PUT", "/api/telegram/two-factor", { token, body: { enabled: true, password } });
  assert.equal((await turnOn("director123")).status, 400, "Telegram is not linked yet");
  editUser("director", (user) => (user.telegramChatId = 77));
  assert.equal((await turnOn("wrong")).status, 400);
  assert.equal((await turnOn("director123")).status, 200);

  const first = await login("director", "director123");
  assert.equal(first.data.twoFactorRequired, true);
  assert.equal(first.data.token, undefined);
  assert.equal(first.data.user, undefined);
  assert.equal(sent.at(-1).chat_id, 77);

  assert.equal((await verify(first.data.challengeId, wrong(lastCode()))).status, 401);
  const done = await verify(first.data.challengeId, lastCode());
  assert.equal(done.status, 200);
  assert.equal((await call("GET", "/api/auth/me", { token: done.data.token })).data.user.twoFactorEnabled, true);
  assert.equal((await verify(first.data.challengeId, lastCode())).status, 401, "a code works once");

  // An open session can neither move the codes to another chat nor turn them off.
  assert.equal((await call("POST", "/api/telegram/link", { token })).status, 409);
  assert.equal((await call("DELETE", "/api/telegram/link", { token })).status, 409);
  const off = await call("PUT", "/api/telegram/two-factor", { token, body: { enabled: false, password: "wrong" } });
  assert.equal(off.status, 400);
});

test("a wrong password never sends a code; others sign in as before", async () => {
  const count = sent.length;
  assert.equal((await login("director", "wrong")).status, 401);
  assert.equal(sent.length, count);
  assert.ok((await login("teacher", "teacher123")).data.token);
});

test("a failed message gives no way in; only an administrator can turn the step off", async () => {
  telegramFails = true;
  const failed = await login("director", "director123");
  telegramFails = false;
  assert.equal(failed.status, 503);
  assert.equal(failed.data.token, undefined);

  const directorId = store.readDb().users.find((user) => user.username === "director").id;
  const teacher = (await login("teacher", "teacher123")).data.token;
  const admin = (await login("admin", "admin123")).data.token;
  const url = `/api/users/${directorId}/two-factor`;
  assert.equal((await call("DELETE", url, { token: teacher })).status, 403);
  assert.equal((await call("DELETE", url, { token: admin })).status, 200);
  assert.ok((await login("director", "director123")).data.token);
});

test("codes expire, die after five wrong attempts and are limited in number", async () => {
  const user = { id: "u1", telegramChatId: 5, passwordHash: "h" };
  const start = Date.now();
  const expired = await twoFactor.startChallenge(user, start);
  assert.equal(twoFactor.finishChallenge(expired, lastCode(), start + 5 * 60 * 1000), null);

  const guessed = await twoFactor.startChallenge(user, start);
  const code = lastCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal(twoFactor.finishChallenge(guessed, wrong(code), start), null);
  }
  assert.equal(twoFactor.finishChallenge(guessed, code, start), null);

  const older = await twoFactor.startChallenge(user, start);
  const olderCode = lastCode();
  await twoFactor.startChallenge(user, start);
  assert.equal(twoFactor.finishChallenge(older, olderCode, start), null, "a newer code replaces the older one");
  await twoFactor.startChallenge(user, start);
  assert.equal(await twoFactor.startChallenge(user, start), null, "the sixth code is refused");
  assert.ok(await twoFactor.startChallenge(user, start + 15 * 60 * 1000 + 1));
});
