const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-deadlines-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");

const app = require("../src/app");
const store = require("../src/data/store");
const { addWorkingDays, collegeDate } = require("../src/utils/deadlines");

let server;
let baseUrl;

async function call(method, url, { token, body, form } = {}) {
  const response = await fetch(baseUrl + url, {
    method,
    headers: {
      ...(form ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  return { status: response.status, data: await response.json() };
}

async function login(username, password) {
  return (await call("POST", "/api/auth/login", { body: { username, password } })).data.token;
}

function shiftDate(days) {
  const date = new Date(`${collegeDate()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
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

test("a task sent with a document carries its due date and deadline state", async () => {
  const director = await login("director", "director123");
  const created = await call("POST", "/api/documents/generate-letterhead", {
    token: director,
    body: { title: "Мөөнөттүү документ", category: "orders", description: "Сыноо" },
  });
  assert.equal(created.status, 201);
  const documentId = created.data.document.id;
  const users = (await call("GET", "/api/users", { token: director })).data.users;
  const teacher = users.find((user) => user.username === "teacher");

  const pastDate = await call("POST", `/api/documents/${documentId}/assign`, {
    token: director,
    body: { recipientId: teacher.id, assignmentType: "execution", dueDate: shiftDate(-1) },
  });
  assert.equal(pastDate.status, 400, "a due date in the past is refused");

  const badDate = await call("POST", `/api/documents/${documentId}/assign`, {
    token: director,
    body: { recipientId: teacher.id, assignmentType: "execution", dueDate: "31.12.2026" },
  });
  assert.equal(badDate.status, 400);

  const assigned = await call("POST", `/api/documents/${documentId}/assign`, {
    token: director,
    body: { recipientId: teacher.id, assignmentType: "execution", dueDate: shiftDate(1) },
  });
  assert.equal(assigned.status, 201);
  const [assignment] = assigned.data.document.assignments;
  assert.equal(assignment.dueDate, shiftDate(1));
  assert.equal(assignment.deadlineState, "soon");

  const done = await call("PUT", `/api/documents/${documentId}/assignments/${assignment.id}/status`, {
    token: director,
    body: { status: "completed" },
  });
  assert.equal(done.status, 200);
  assert.equal(done.data.document.assignments[0].deadlineState, null, "a completed task is never overdue");
});

test("a request sent to the director is due in three working days", async () => {
  const teacher = await login("teacher", "teacher123");
  const form = new FormData();
  Object.entries({ type: "Кызматтык кат", documentTitle: "Мөөнөттүү арыз", reason: "Сыноо" }).forEach(([key, value]) =>
    form.append(key, value)
  );
  const created = await call("POST", "/api/requests", { token: teacher, form });
  assert.equal(created.status, 201);
  assert.equal(created.data.request.dueDate, addWorkingDays(collegeDate(), 3));
  assert.ok(["ok", "soon", "today"].includes(created.data.request.deadlineState));

  const director = await login("director", "director123");
  const signed = await call("PUT", `/api/requests/${created.data.request.id}/status`, {
    token: director,
    body: { status: "approved" },
  });
  assert.equal(signed.status, 200);
  assert.equal(signed.data.request.deadlineState, null, "the director has acted, so nothing is due");
});

test("due-day reminders are saved as notifications once, also across restarts of the check", async () => {
  const { runReminders } = require("../src/utils/reminders");
  const director = await login("director", "director123");
  const created = await call("POST", "/api/documents/generate-letterhead", {
    token: director,
    body: { title: "Эскертмелүү документ", category: "orders", description: "Сыноо" },
  });
  const teacher = (await call("GET", "/api/users", { token: director })).data.users.find((user) => user.username === "teacher");
  const dueDate = shiftDate(2);
  await call("POST", `/api/documents/${created.data.document.id}/assign`, {
    token: director,
    body: { recipientId: teacher.id, assignmentType: "execution", dueDate },
  });

  // 10:00 in Bishkek on the due day.
  const dueDay = new Date(`${dueDate}T04:00:00.000Z`);
  const storage = { readDb: store.readDb, writeDb: store.writeDb, createId: store.createId };
  assert.ok(runReminders(storage, dueDay) >= 1);
  assert.equal(runReminders(storage, dueDay), 0, "the sent mark is stored, so nothing is repeated");

  const notifications = store.readDb().notifications.filter(
    (item) => item.userId === teacher.id && item.title === "Бүгүн мөөнөттүн акыркы күнү"
  );
  assert.equal(notifications.length, 1);
  assert.match(notifications[0].text, /Эскертмелүү документ/);
});
