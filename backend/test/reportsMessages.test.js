const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-reports-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");

const app = require("../src/app");
const store = require("../src/data/store");
const { buildReviewStats, countByMonth, isInPeriod } = require("../src/utils/reportStats");

const REVIEW = "Директор карап жатат";
const SIGNED = "Директор кол койду";
const RETURNED = "Окутуучуга кайтарылды";
const PASSWORDS = { director: "director123", teacher: "teacher123", hr: "hr123456" };
const tokens = {};
let server;
let baseUrl;

async function call(method, url, user, body) {
  const response = await fetch(baseUrl + url, {
    method,
    headers: { "Content-Type": "application/json", ...(user ? { Authorization: `Bearer ${tokens[user]}` } : {}) },
    body: body && JSON.stringify(body),
  });
  const isJson = (response.headers.get("content-type") || "").includes("json");
  return { status: response.status, data: isJson ? await response.json() : await response.text() };
}

const userId = (username) => store.readDb().users.find((user) => user.username === username).id;

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  for (const [username, password] of Object.entries(PASSWORDS)) {
    tokens[username] = (await call("POST", "/api/auth/login", null, { username, password })).data.token;
  }
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  store.closeStorage();
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

test("the director's speed counts every time a request was sent", () => {
  const step = (status, createdAt) => ({ status, createdAt });
  const stats = buildReviewStats([
    {
      status: SIGNED,
      routeHistory: [
        // Friday to Wednesday is three working days: still on time.
        step(REVIEW, "2026-12-04T05:00:00Z"),
        step(RETURNED, "2026-12-09T05:00:00Z"),
        // Monday to Friday is four working days: late.
        step(REVIEW, "2026-12-14T05:00:00Z"),
        step(SIGNED, "2026-12-18T05:00:00Z"),
        step("Аткарылды", "2026-12-30T05:00:00Z"),
      ],
    },
    { status: REVIEW, dueDate: "2020-01-01", routeHistory: [step(REVIEW, "2019-12-27T05:00:00Z")] },
    { status: "Долбоор", routeHistory: [step("Долбоор", "2026-12-01T05:00:00Z")] },
  ]);
  assert.deepEqual(stats, {
    decided: 2,
    onTime: 1,
    onTimePercent: 50,
    averageDays: 4.5,
    overdueNow: 1,
    limitWorkingDays: 3,
  });
  assert.equal(buildReviewStats([]).onTimePercent, null);
});

test("months without requests are shown as zero, in college time", () => {
  const items = ["2026-10-05T10:00:00Z", "2026-12-31T20:00:00Z", "broken"].map((createdAt) => ({ createdAt }));
  assert.deepEqual(countByMonth(items), [
    { month: "2026-10", total: 1 },
    { month: "2026-11", total: 0 },
    { month: "2026-12", total: 0 },
    { month: "2027-01", total: 1 },
  ]);
  assert.equal(isInPeriod("2026-12-31T20:00:00Z", { from: "2027-01-01", to: "2027-01-01" }), true);
  assert.equal(isInPeriod("2026-12-31T20:00:00Z", { from: "", to: "2026-12-31" }), false);
});

test("the report counts only the chosen period, in every format", async () => {
  const create = () =>
    call("POST", "/api/requests", "teacher", { type: "Кызматтык кат", documentTitle: "Кат", reason: "Себеп", status: REVIEW });
  assert.equal((await create()).status, 201);

  const all = (await call("GET", "/api/reports/summary", "director")).data;
  assert.ok(all.requestTotals.total >= 1);
  assert.ok(all.requestsByType["Кызматтык кат"] >= 1);

  const past = (await call("GET", "/api/reports/summary?from=2001-01-01&to=2001-12-31", "director")).data;
  assert.equal(past.requestTotals.total, 0);
  assert.equal(past.totalDocuments, 0);
  assert.deepEqual(past.requestsByMonth, []);
  assert.deepEqual(past.usersByRole, all.usersByRole, "the staff does not depend on the period");

  const csv = await call("GET", "/api/reports/summary.csv?from=2001-01-01&to=2001-12-31", "director");
  assert.match(csv.data, /requestTotals;total;0/);
  assert.match(csv.data, /meta;rangeFrom;2001-01-01/);
  const pdf = await call("GET", "/api/reports/summary.pdf?from=2001-01-01", "director");
  assert.ok(pdf.data.startsWith("%PDF"));

  for (const query of ["from=2026-02-30", "to=yesterday", "from=2026-12-02&to=2026-12-01"]) {
    assert.equal((await call("GET", `/api/reports/summary?${query}`, "director")).status, 400);
  }
  assert.equal((await call("GET", "/api/reports/summary", "teacher")).status, 403);
});

test("opening a conversation reads only that person's messages and their notifications", async () => {
  await call("PUT", "/api/messages/read-all/inbox", "hr", {});
  await call("PUT", "/api/notifications/read-all", "hr", {});
  const receiverId = userId("hr");
  for (const sender of ["director", "director", "teacher"]) {
    await call("POST", "/api/messages", sender, { receiverId, text: "Салам" });
  }

  const url = `/api/messages/read-all/from/${userId("director")}`;
  assert.equal((await call("PUT", url, null, {})).status, 401);
  assert.equal((await call("PUT", url, "hr", {})).data.updatedCount, 2);
  const badges = (await call("GET", "/api/notifications/badges", "hr")).data;
  assert.equal(badges.unreadMessages, 1);
  assert.equal(badges.unreadNotifications, 1);
  assert.equal((await call("PUT", url, "hr", {})).data.updatedCount, 0);
});
