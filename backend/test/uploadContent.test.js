const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-content-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");

const app = require("../src/app");
const store = require("../src/data/store");
const { matchesFileExtension } = require("../src/utils/uploadValidation");
const { UPLOAD_DIR } = require("../src/utils/config");

const zip = (folder) => Buffer.from(`PK\x03\x04....[Content_Types].xml....${folder}document.xml`, "latin1");
const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
const html = Buffer.from("<html><script>alert(1)</script></html>");
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

let server;
let baseUrl;
let token;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "teacher", password: "teacher123" }),
  });
  token = (await response.json()).token;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  store.closeStorage();
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

async function upload(url, field, content, type, name, fields = {}) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  form.append(field, new Blob([content], { type }), name);
  const response = await fetch(baseUrl + url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: response.status, data: await response.json() };
}

test("content is recognised by its signature", () => {
  const accepted = [
    ["a.pdf", Buffer.from("%PDF-1.7\n")],
    ["a.pdf", Buffer.from("\uFEFF%PDF-1.7\n")],
    ["a.doc", ole],
    ["a.doc", Buffer.from("{\\rtf1 text}")],
    ["a.docx", zip("word/")],
    ["a.docx", ole],
    ["a.xls", ole],
    ["A.XLSX", zip("xl/")],
    ["a.png", png],
    ["a.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
    ["a.webp", Buffer.from("RIFF1234WEBPVP8 ")],
  ];
  accepted.forEach(([name, content]) => assert.equal(matchesFileExtension(content, name), true, name));

  const rejected = [
    ["a.pdf", html],
    ["a.pdf", Buffer.alloc(0)],
    ["a.docx", zip("xl/")],
    ["a.xlsx", Buffer.from("PK\x03\x04 any other archive")],
    ["a.doc", Buffer.from("MZ executable")],
    ["a.png", html],
    ["a.webp", Buffer.from("RIFF1234WAVE")],
    ["a.exe", Buffer.from("%PDF-1.7")],
  ];
  rejected.forEach(([name, content]) => assert.equal(matchesFileExtension(content, name), false, name));
});

test("a disguised upload is rejected and removed from disk", async () => {
  const attempts = [
    ["/api/documents", "file", "application/pdf", "fake.pdf", { title: "Fake", category: "orders" }],
    ["/api/requests", "attachment", "application/pdf", "fake.pdf", { title: "Fake" }],
    ["/api/users/me/avatar", "avatar", "image/png", "fake.png", {}],
  ];
  for (const [url, field, type, name, fields] of attempts) {
    const { status, data } = await upload(url, field, html, type, name, fields);
    assert.equal(status, 400, url);
    assert.match(data.message, /мазмуну/, url);
  }

  await new Promise((resolve) => setTimeout(resolve, 100));
  const left = fs.readdirSync(UPLOAD_DIR, { recursive: true }).filter((name) => /\.(pdf|png)$/.test(name));
  assert.deepEqual(left, []);
});

test("a real image is accepted as an avatar", async () => {
  const { status } = await upload("/api/users/me/avatar", "avatar", png, "image/png", "me.png");
  assert.equal(status, 200);
});
