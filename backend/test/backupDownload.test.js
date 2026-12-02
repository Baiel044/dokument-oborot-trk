const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { readZip } = require("./helpers/readZip");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-backup-download-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");

const app = require("../src/app");
const store = require("../src/data/store");

let server;
let baseUrl;

async function login(username, password) {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return (await response.json()).token;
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

test("only an administrator can download the backup", async () => {
  const director = await login("director", "director123");
  const response = await fetch(`${baseUrl}/api/admin/backup/download`, { headers: { Authorization: `Bearer ${director}` } });
  assert.equal(response.status, 403);
  assert.equal((await fetch(`${baseUrl}/api/admin/backup/download`)).status, 401);
});

test("the backup ZIP holds a database snapshot and every uploaded file, and the download is remembered", async () => {
  fs.mkdirSync(path.join(process.env.UPLOAD_DIR, "avatars"), { recursive: true });
  fs.writeFileSync(path.join(process.env.UPLOAD_DIR, "арыз.pdf"), "%PDF-1.4 test");
  fs.writeFileSync(path.join(process.env.UPLOAD_DIR, "avatars", "a.png"), Buffer.from([1, 2, 3]));

  const admin = await login("admin", "admin123");
  const before = await (await fetch(`${baseUrl}/api/admin/backup`, { headers: { Authorization: `Bearer ${admin}` } })).json();
  assert.equal(before.lastDownloadedAt, null);

  const response = await fetch(`${baseUrl}/api/admin/backup/download`, { headers: { Authorization: `Bearer ${admin}` } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/zip");
  assert.match(response.headers.get("content-disposition"), /eduflow-backup-\d{4}-\d{2}-\d{2}\.zip/);

  const entries = readZip(Buffer.from(await response.arrayBuffer()));
  const names = entries.map((entry) => entry.name).sort();
  assert.deepEqual(names, ["eduflow.sqlite", "uploads/avatars/a.png", "uploads/арыз.pdf"]);
  const database = entries.find((entry) => entry.name === "eduflow.sqlite").data;
  assert.equal(database.subarray(0, 15).toString(), "SQLite format 3");

  const status = await (await fetch(`${baseUrl}/api/admin/backup`, { headers: { Authorization: `Bearer ${admin}` } })).json();
  assert.ok(status.lastDownloadedAt, "the time of the download is saved");
  assert.ok(store.readDb().auditLogs.some((log) => log.action === "Backup жүктөлүп алынды"));
});
