const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-archive-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");

const app = require("../src/app");
const store = require("../src/data/store");

let server;
let baseUrl;

async function call(method, url, { token, form } = {}) {
  const response = await fetch(baseUrl + url, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  const type = response.headers.get("content-type") || "";
  return { status: response.status, data: type.includes("json") ? await response.json() : null };
}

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

test("each employee sees their own archive; leadership and HR see everyone's", async () => {
  const teacher = await login("teacher", "teacher123");
  const form = new FormData();
  Object.entries({ type: "Кызматтык кат", documentTitle: "Архивдеги арыз", reason: "Сыноо" }).forEach(([key, value]) => form.append(key, value));
  form.append("attachment", new Blob(["%PDF-1.4\n%test\n"], { type: "application/pdf" }), "arhiv.pdf");
  const created = await call("POST", "/api/requests", { token: teacher, form });
  assert.equal(created.status, 201);
  const fileName = path.basename(created.data.request.attachment.filePath);

  const own = await call("GET", "/api/archive", { token: teacher });
  assert.equal(own.status, 200);
  assert.ok(own.data.sent.some((item) => item.title === "Архивдеги арыз"));
  const teacherId = own.data.user.id;

  const director = await login("director", "director123");
  const directorId = (await call("GET", "/api/archive", { token: director })).data.user.id;
  assert.equal((await call("GET", `/api/archive?userId=${directorId}`, { token: teacher })).status, 403);
  assert.equal((await call("GET", "/api/archive/people", { token: teacher })).status, 403);

  const hr = await login("hr", "hr123456");
  const people = await call("GET", "/api/archive/people", { token: hr });
  assert.equal(people.status, 200);
  assert.ok(people.data.people.some((person) => person.id === teacherId && person.sent >= 1));
  const teacherArchive = await call("GET", `/api/archive?userId=${teacherId}`, { token: hr });
  assert.equal(teacherArchive.status, 200);
  assert.equal(teacherArchive.data.user.id, teacherId);
  assert.equal((await call("GET", "/api/archive?userId=nobody", { token: hr })).status, 404);

  // HR can open the files it sees in the archive; other departments still cannot.
  assert.equal((await call("GET", `/api/files/${fileName}`, { token: hr })).status, 200);
  const academic = await login("academic", "academic123");
  assert.equal((await call("GET", `/api/files/${fileName}`, { token: academic })).status, 403);
});
