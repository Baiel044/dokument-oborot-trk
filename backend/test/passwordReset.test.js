const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-reset-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");
process.env.RESEND_API_KEY = "test-key";
process.env.EMAIL_FROM = "EduFlow TRK <no-reply@example.test>";

const emails = [];
let mailStatus = 200;
let mailServer;
let server;
let store;
let baseUrl;

const listen = (item) => new Promise((resolve) => item.listen(0, "127.0.0.1", resolve));

before(async () => {
  mailServer = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      emails.push({ auth: req.headers.authorization, url: req.url, ...JSON.parse(body) });
      res.writeHead(mailStatus, { "Content-Type": "application/json" }).end("{}");
    });
  });
  await listen(mailServer);
  process.env.RESEND_API_URL = `http://127.0.0.1:${mailServer.address().port}`;
  store = require("../src/data/store");
  server = http.createServer(require("../src/app"));
  await listen(server);
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const item of [server, mailServer]) {
    item.closeAllConnections();
    await new Promise((resolve) => item.close(resolve));
  }
  store.closeStorage();
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

async function post(url, body) {
  const response = await fetch(baseUrl + url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

const findUser = (username) => store.readDb().users.find((user) => user.username === username);
const reset = (token, newPassword, confirmPassword = newPassword) =>
  post("/api/auth/reset-password", { token, newPassword, confirmPassword });

async function waitFor(check) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail("timed out");
}

async function requestToken(username) {
  const count = emails.length;
  await post("/api/auth/forgot-password", { email: findUser(username).email });
  await waitFor(() => emails.length > count);
  return emails.at(-1).text.match(/\/reset-password#([0-9a-f]{64})/)[1];
}

test("the emailed link sets a new password exactly once and closes old sessions", async () => {
  const oldSession = (await post("/api/auth/login", { username: "teacher", password: "teacher123" })).data.token;
  // Sessions are compared on whole seconds.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const token = await requestToken("teacher");

  const mail = emails.at(-1);
  assert.equal(mail.url, "/emails");
  assert.equal(mail.auth, "Bearer test-key");
  assert.deepEqual(mail.to, [findUser("teacher").email]);
  assert.ok(!JSON.stringify(findUser("teacher")).includes(token), "only the hash is stored");

  assert.equal((await reset(token, "short")).status, 400);
  assert.equal((await reset(token, "new-password-1", "different-1")).status, 400);
  assert.equal((await reset(token, "new-password-1")).status, 200);
  assert.equal((await reset(token, "new-password-2")).status, 400);

  assert.equal((await post("/api/auth/login", { username: "teacher", password: "teacher123" })).status, 401);
  assert.equal((await post("/api/auth/login", { username: "teacher", password: "new-password-1" })).status, 200);
  const me = await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${oldSession}` } });
  assert.equal(me.status, 401);
});

test("an expired, missing or blocked user's token is refused", async () => {
  const token = await requestToken("hr");
  let db = store.readDb();
  db.users.find((user) => user.username === "hr").passwordResetExpiresAt = new Date(Date.now() - 1000).toISOString();
  store.writeDb(db);
  assert.equal((await reset(token, "new-password-1")).status, 400);
  assert.equal((await reset(undefined, "new-password-1")).status, 400);

  db = store.readDb();
  const user = db.users.find((item) => item.username === "hr");
  user.passwordResetExpiresAt = new Date(Date.now() + 60000).toISOString();
  user.status = "blocked";
  store.writeDb(db);
  assert.equal((await reset(token, "new-password-1")).status, 400);
});

test("an unknown email gets the same answer, and a failed email goes to the administrator", async () => {
  mailStatus = 500;
  const count = emails.length;
  const known = await post("/api/auth/forgot-password", { email: findUser("accountant").email });
  const unknown = await post("/api/auth/forgot-password", { email: "nobody@example.test" });
  assert.deepEqual(known, unknown);

  const name = findUser("accountant").fullName;
  await waitFor(() => store.readDb().notifications.some((item) => item.text.startsWith(name)));
  assert.equal(emails.length, count + 1);
});
