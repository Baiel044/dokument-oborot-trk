const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-maintenance-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");
process.env.AUDIT_KEEP_DAYS = "365";

const app = require("../src/app");
const store = require("../src/data/store");
const { runMaintenance } = require("../src/utils/maintenance");

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2027-06-01T00:00:00.000Z");
const disk = (usedPercent) => ({ usedPercent, freeBytes: 100 * 1024 * 1024 });
const warnings = () => store.readDb().notifications.filter((item) => item.title.includes("диски"));
let server;
let baseUrl;

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  store.closeStorage();
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

test("only audit entries past the limit are deleted, for good", () => {
  const db = store.readDb();
  db.auditLogs = [
    { id: "new", action: "a", createdAt: new Date(NOW - 364 * DAY).toISOString() },
    { id: "old", action: "a", createdAt: new Date(NOW - 366 * DAY).toISOString() },
    { id: "undated", action: "a" },
  ];
  store.writeDb(db);
  const users = store.readDb().users.length;

  assert.equal(runMaintenance(store, NOW, disk(10)).removedLogs, 1);
  store.closeStorage();
  assert.deepEqual(store.readDb().auditLogs.map((log) => log.id), ["new", "undated"]);
  assert.equal(store.readDb().users.length, users);
});

test("administrators are warned about a filling disk, but not every day", () => {
  assert.equal(runMaintenance(store, NOW, disk(79)).diskWarning, false);
  assert.equal(runMaintenance(store, NOW, disk(81)).diskWarning, true);
  const [warning] = warnings();
  assert.equal(store.readDb().users.find((user) => user.id === warning.userId).roleCode, "ADMIN");
  assert.equal(runMaintenance(store, new Date(+NOW + 6 * DAY), disk(82)).diskWarning, false);
  assert.equal(runMaintenance(store, new Date(+NOW + 6 * DAY), disk(91)).diskWarning, true, "90% is reported at once");
  assert.equal(runMaintenance(store, new Date(+NOW + 7 * DAY), disk(92)).diskWarning, true, "then daily");
  assert.equal(warnings().length, 3);
});

test("only an administrator sees the disk usage", async () => {
  const get = async (username, password) => {
    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const { token } = await login.json();
    return fetch(`${baseUrl}/api/admin/backup/storage`, { headers: { Authorization: `Bearer ${token}` } });
  };
  assert.equal((await get("director", "director123")).status, 403);
  fs.writeFileSync(path.join(process.env.UPLOAD_DIR, "a.pdf"), Buffer.alloc(1234));
  const usage = await (await get("admin", "admin123")).json();
  assert.equal(usage.uploadsBytes, 1234);
  assert.ok(usage.databaseBytes > 0 && usage.totalBytes >= usage.usedBytes);
});
