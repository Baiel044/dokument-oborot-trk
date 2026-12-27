const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eduflow-workflow-"));
process.env.DATA_DIR = path.join(TEST_DIR, "data");
process.env.UPLOAD_DIR = path.join(TEST_DIR, "uploads");

const app = require("../src/app");
const store = require("../src/data/store");

const REVIEW = "Директор карап жатат";
const SIGNED = "Директор кол койду";
const RETURNED = "Окутуучуга кайтарылды";
const REJECTED = "Четке кагылды";
const COMPLETED = "Аткарылды";
const PASSWORDS = {
  admin: "admin123",
  director: "director123",
  teacher: "teacher123",
  academic: "academic123",
  hr: "hr123456",
  accountant: "account123",
};

let server;
let baseUrl;
const tokens = {};

async function call(method, url, user, body) {
  const isForm = body instanceof FormData;
  const response = await fetch(baseUrl + url, {
    method,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...(user ? { Authorization: `Bearer ${tokens[user]}` } : {}),
    },
    body: isForm ? body : body && JSON.stringify(body),
  });
  const text = await response.text();
  const isJson = (response.headers.get("content-type") || "").includes("json");
  return { status: response.status, data: isJson ? JSON.parse(text) : text };
}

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

function form(field, fields) {
  const data = new FormData();
  Object.entries(fields).forEach(([key, value]) => data.append(key, value));
  data.append(field, new Blob(["%PDF-1.4\n%test\n"], { type: "application/pdf" }), "file.pdf");
  return data;
}

async function createDocument(fields = {}, user = "teacher") {
  const { status, data } = await call(
    "POST",
    "/api/documents",
    user,
    form("file", { title: "Workflow", category: "orders", ...fields })
  );
  assert.equal(status, 201);
  return data.document;
}

async function createRequest(fields = {}) {
  const { status, data } = await call(
    "POST",
    "/api/requests",
    "teacher",
    form("attachment", { type: "Башка", documentTitle: "Арыз", reason: "Себеп", ...fields })
  );
  assert.equal(status, 201, data.message);
  return data.request;
}

const setDocumentStatus = (id, user, status, comment) =>
  call("PATCH", `/api/documents/${id}/status`, user, { status, comment });
const setRequestStatus = (id, user, body) => call("PUT", `/api/requests/${id}/status`, user, body);
const openFile = (user, filePath) => call("GET", `/api/files/${path.basename(filePath)}`, user);

test("a document goes from draft to completed, and every step is recorded", async () => {
  const { id, status } = await createDocument();
  assert.equal(status, "draft");

  assert.equal((await setDocumentStatus(id, "teacher", "submitted")).data.document.currentRecipientRole, "DIRECTOR");
  assert.equal((await setDocumentStatus(id, "teacher", "pending")).status, 403);
  assert.equal((await setDocumentStatus(id, "director", "pending")).status, 200);
  assert.equal((await setDocumentStatus(id, "teacher", "approved")).status, 403);

  const approved = await setDocumentStatus(id, "director", "approved");
  assert.equal(approved.status, 200);
  assert.ok(approved.data.officialPdf.fileName, "approval creates the official PDF");
  assert.equal(approved.data.document.currentRecipientRole, null);

  const completed = await setDocumentStatus(id, "teacher", "completed");
  assert.deepEqual(
    completed.data.document.routeHistory.map((step) => step.status),
    ["draft", "submitted", "pending", "approved", "completed"]
  );
});

test("a returned document can be sent again; a rejected one is final", async () => {
  const { id } = await createDocument({ status: "submitted" });
  await setDocumentStatus(id, "director", "pending");
  const returned = await setDocumentStatus(id, "director", "returned", "Оңдоңуз");
  assert.equal(returned.data.document.currentRecipientRole, "TEACHER");
  assert.equal(returned.data.document.returnComment, "Оңдоңуз");

  assert.equal((await setDocumentStatus(id, "teacher", "submitted")).status, 200);
  await setDocumentStatus(id, "director", "pending");
  assert.equal((await setDocumentStatus(id, "director", "rejected")).status, 200);
  for (const status of ["submitted", "pending", "approved", "completed"]) {
    assert.equal((await setDocumentStatus(id, "admin", status)).status, 400, status);
  }
});

test("steps of the document workflow cannot be skipped, even by an administrator", async () => {
  const { id } = await createDocument();
  for (const status of ["pending", "approved", "returned", "completed", "unknown"]) {
    assert.equal((await setDocumentStatus(id, "admin", status)).status, 400, status);
  }
  assert.equal((await call("POST", `/api/documents/${id}/approve`, "teacher")).status, 403);
  assert.equal((await setDocumentStatus("missing", "admin", "submitted")).status, 404);
});

test("documents are numbered per category without gaps or repeats", async () => {
  const documents = await Promise.all([1, 2, 3].map(() => createDocument({ category: "certificates" })));
  const numbers = documents.map((document) => document.documentNumber).sort();
  const first = Number(numbers[0].split("/")[1]);
  assert.deepEqual(numbers, [0, 1, 2].map((step) => `№3/${first + step}`));

  // Deleting the newest document does not free its number.
  const newest = documents.find((document) => document.documentNumber === numbers[2]);
  assert.equal((await call("DELETE", `/api/documents/${newest.id}`, "teacher")).status, 200);
  assert.equal((await createDocument({ category: "certificates" })).documentNumber, `№3/${first + 3}`);
});

test("a request is signed, sent to HR and completed there", async () => {
  const request = await createRequest();
  assert.equal(request.status, REVIEW);

  assert.equal((await setRequestStatus(request.id, "teacher", { status: SIGNED })).status, 403);
  assert.equal((await setRequestStatus(request.id, "director", { nextRoleCode: "HR" })).status, 400);

  const signed = (await setRequestStatus(request.id, "director", { status: SIGNED })).data.request;
  assert.equal(signed.status, SIGNED);
  assert.ok(signed.directorSignature.signatureCode);
  assert.match(signed.officialDocument.documentNumber, /^№1\/\d+$/);

  assert.equal((await setRequestStatus(request.id, "director", { nextRoleCode: "NOBODY" })).status, 400);
  const sent = (await setRequestStatus(request.id, "director", { status: "Кадрлар бөлүмүнө жөнөтүлдү" })).data.request;
  assert.equal(sent.currentRecipientRole, "HR");

  assert.equal((await call("PUT", `/api/requests/${request.id}/complete`, "accountant", {})).status, 403);
  const completed = await call("PUT", `/api/requests/${request.id}/complete`, "hr", { comment: "Даяр" });
  assert.equal(completed.data.request.status, COMPLETED);
  assert.equal(completed.data.request.currentRecipientRole, null);
});

test("a returned request can be corrected and sent again; one under review cannot be edited", async () => {
  const { id } = await createRequest();
  const edit = () => call("PUT", `/api/requests/${id}`, "teacher", { reason: "Оңдолгон себеп" });
  assert.equal((await edit()).status, 400);

  const returned = (await setRequestStatus(id, "director", { status: RETURNED, directorComment: "Оңдоңуз" })).data.request;
  assert.equal(returned.currentRecipientRole, "TEACHER");
  assert.equal((await call("PUT", `/api/requests/${id}`, "hr", { reason: "x" })).status, 403);
  assert.equal((await edit()).data.request.reason, "Оңдолгон себеп");

  assert.equal((await call("PUT", `/api/requests/${id}/submit`, "hr", {})).status, 403);
  assert.equal((await call("PUT", `/api/requests/${id}/submit`, "teacher", {})).data.request.status, REVIEW);
  assert.equal((await call("PUT", `/api/requests/${id}/submit`, "teacher", {})).status, 400);
});

test("a rejected request leaves the director and cannot be signed or completed", async () => {
  const { id } = await createRequest();
  assert.equal((await setRequestStatus(id, "director", { status: REJECTED })).data.request.currentRecipientRole, null);
  assert.equal((await setRequestStatus(id, "director", { status: SIGNED })).status, 400);
  assert.equal((await call("PUT", `/api/requests/${id}/complete`, "director", {})).status, 400);
});

test("a request file opens for its author and the current department only", async () => {
  const request = await createRequest();
  const file = request.attachment.filePath;
  assert.equal((await openFile(null, file)).status, 401);
  assert.equal((await openFile("teacher", file)).status, 200);
  assert.equal((await openFile("director", file)).status, 200);
  assert.equal((await openFile("accountant", file)).status, 403);

  await setRequestStatus(request.id, "director", { status: SIGNED });
  await setRequestStatus(request.id, "director", { nextRoleCode: "ACCOUNTANT", status: "Бухгалтерияга жөнөтүлдү" });
  assert.equal((await openFile("accountant", file)).status, 200);
  assert.equal((await openFile("academic", file)).status, 403);
  assert.equal((await openFile("teacher", "unknown.pdf")).status, 404);
});

test("a document file opens for a colleague only after the document is assigned to them", async () => {
  const document = await createDocument();
  assert.equal((await openFile("accountant", document.filePath)).status, 403);
  assert.equal((await call("GET", `/api/documents/${document.id}`, "accountant")).status, 403);

  const recipientId = store.readDb().users.find((user) => user.username === "accountant").id;
  const body = { recipientId, assignmentType: "review" };
  assert.equal((await call("POST", `/api/documents/${document.id}/assign`, "teacher", body)).status, 403);
  const assigned = await call("POST", `/api/documents/${document.id}/assign`, "director", body);
  assert.equal(assigned.status, 201);
  assert.equal((await openFile("accountant", document.filePath)).status, 200);

  const url = `/api/documents/${document.id}/assignments/${assigned.data.document.assignments[0].id}/status`;
  assert.equal((await call("PUT", url, "academic", { status: "read" })).status, 403);
  assert.equal((await call("PUT", url, "accountant", { status: "completed" })).status, 200);
});

test("a forgotten password is reported to the administrators, with the same answer for unknown emails", async () => {
  const teacher = store.readDb().users.find((user) => user.username === "teacher");
  const known = await call("POST", "/api/auth/forgot-password", null, { email: teacher.email });
  const count = store.readDb().notifications.length;
  assert.deepEqual(await call("POST", "/api/auth/forgot-password", null, { email: "nobody@example.test" }), known);
  assert.equal(store.readDb().notifications.length, count);

  const admin = store.readDb().users.find((user) => user.username === "admin");
  const [notification] = store.readDb().notifications;
  assert.equal(notification.userId, admin.id);
  assert.ok(notification.text.startsWith(teacher.fullName));
});

test("menu badges count only the user's own unread messages and notifications", async () => {
  assert.equal((await call("GET", "/api/notifications/badges", null)).status, 401);
  const badges = async (user) => (await call("GET", "/api/notifications/badges", user)).data;
  const before = { hr: await badges("hr"), academic: await badges("academic") };

  const receiverId = store.readDb().users.find((user) => user.username === "hr").id;
  await call("POST", "/api/messages", "director", { receiverId, text: "Салам" });
  assert.deepEqual(await badges("hr"), {
    waitingRequests: 0,
    unreadMessages: before.hr.unreadMessages + 1,
    unreadNotifications: before.hr.unreadNotifications + 1,
  });
  assert.deepEqual(await badges("academic"), before.academic);

  await call("PUT", "/api/notifications/read-all", "hr", {});
  assert.equal((await badges("hr")).unreadNotifications, 0);
});

test("the status filter lists each request status once, without English aliases", async () => {
  const { requestStatuses } = (await call("GET", "/api/meta/catalogs", "director")).data;
  assert.ok(requestStatuses.includes(REVIEW) && requestStatuses.includes(COMPLETED));
  assert.deepEqual(requestStatuses.filter((status) => /[a-z]/i.test(status)), []);
  // Old links and records with an English status are still understood.
  const byAlias = (await call("GET", "/api/requests?status=pending", "admin")).data.requests;
  const byStatus = (await call("GET", `/api/requests?status=${encodeURIComponent(REVIEW)}`, "admin")).data.requests;
  assert.deepEqual(byAlias, byStatus);
});

test("the letter of a signed request is its official PDF, a second one is never made", async () => {
  const request = await createRequest({ documentTitle: "Кат" });
  const signed = (await setRequestStatus(request.id, "director", { status: SIGNED })).data.request;
  const document = store.readDb().documents.find((item) => item.sourceRequestId === request.id);

  const result = await call("POST", `/api/documents/${document.id}/generate-pdf`, "director", {});
  assert.equal(result.status, 200);
  assert.equal(result.data.officialPdfReused, true);
  assert.equal(result.data.officialPdf.filePath, signed.officialDocument.filePath);
  assert.equal(store.readDb().documents.find((item) => item.id === document.id).officialPdf, undefined);
});

test("the request list is served in pages and finds the page of a linked request", async () => {
  while (store.readDb().requests.length < 5) await createRequest();
  const all = (await call("GET", "/api/requests", "admin")).data;
  assert.equal(all.requests.length, all.total);

  const second = (await call("GET", "/api/requests?limit=2&page=2", "admin")).data;
  assert.deepEqual(second.requests.map((item) => item.id), all.requests.slice(2, 4).map((item) => item.id));
  assert.equal(second.total, all.total);

  const focused = (await call("GET", `/api/requests?limit=2&focus=${all.requests[4].id}`, "admin")).data;
  assert.equal(focused.page, 3);
  assert.ok(focused.requests.some((item) => item.id === all.requests[4].id));

  const beyond = (await call("GET", "/api/requests?limit=2&page=999", "admin")).data;
  assert.ok(beyond.requests.length > 0, "a page past the end shows the last one");
});

test("the request list is split into groups with their counts", async () => {
  const waiting = await createRequest({ documentTitle: "Топ: күтүүдө" });
  const later = await createRequest({ documentTitle: "Топ: кийинчерээк" });
  const signed = await createRequest({ documentTitle: "Топ: кол коюлган" });
  const returned = await createRequest({ documentTitle: "Топ: кайтарылган" });
  await setRequestStatus(signed.id, "director", { status: SIGNED });
  await setRequestStatus(returned.id, "director", { status: "Окутуучуга кайтарылды", nextRoleCode: "TEACHER" });
  const db = store.readDb();
  db.requests.find((item) => item.id === waiting.id).dueDate = "2026-01-05";
  db.requests.find((item) => item.id === later.id).dueDate = "2026-01-06";
  store.writeDb(db);

  const list = async (query, who = "director") => (await call("GET", `/api/requests?q=${encodeURIComponent("Топ:")}${query}`, who)).data;
  const review = await list("&group=review");
  assert.deepEqual(review.requests.map((item) => item.id), [waiting.id, later.id], "the closest deadline comes first");
  assert.equal(review.total, 2);
  assert.deepEqual(review.counts, { all: 4, review: 2, signed: 1, returned: 1, draft: 0, rejected: 0 });
  assert.deepEqual((await list("&group=signed", "teacher")).requests.map((item) => item.id), [signed.id]);
  assert.equal((await list("")).total, 4);

  const waitingCount = (await call("GET", "/api/requests", "director")).data.counts.review;
  assert.equal((await call("GET", "/api/notifications/badges", "director")).data.waitingRequests, waitingCount);
  assert.equal((await call("GET", "/api/notifications/badges", "teacher")).data.waitingRequests, 0);
});

test("a teacher's report about several students is edited, signed and issued as a PDF", async () => {
  const students = ["Асанов Бакыт", "Эсенова Айгүл"];
  const body = {
    type: "Окутуучунун рапорту",
    documentTitle: "Сабакка келбөө",
    reason: "Студенттер сабакка келген жок.",
    studentGroup: "ПОВ-1-24",
    students,
    studentReason: "Сабакка себепсиз келбөө",
    eventDate: "2026-12-01",
    status: "Долбоор",
  };
  const created = await call("POST", "/api/requests", "teacher", body);
  assert.equal(created.status, 201);
  const { id } = created.data.request;
  assert.deepEqual(created.data.request.students, students);

  // Fields missing from the edit keep their saved values.
  const edited = await call("PUT", `/api/requests/${id}`, "teacher", { studentReason: "Тартип бузуу" });
  assert.equal(edited.status, 200);
  assert.deepEqual(edited.data.request.students, students);
  assert.equal(edited.data.request.studentReason, "Тартип бузуу");
  assert.equal(edited.data.request.eventDate, "2026-12-01");

  const found = await call("GET", `/api/requests?q=${encodeURIComponent("эсенова")}`, "teacher");
  assert.deepEqual(found.data.requests.map((item) => item.id), [id]);

  assert.equal((await call("PUT", `/api/requests/${id}/submit`, "teacher", {})).status, 200);
  const signed = await call("PUT", `/api/requests/${id}/status`, "director", { status: SIGNED, nextRoleCode: "DIRECTOR" });
  assert.equal(signed.status, 200);
  assert.ok(signed.data.request.officialDocument?.filePath);
});

test("the author sees the official document of their signed request, without the leadership's tasks", async () => {
  const created = await call("POST", "/api/requests", "teacher", {
    type: "Кызматтык кат",
    documentTitle: "Авторго көрүнгөн кат",
    reason: "Текшерүү",
    status: REVIEW,
  });
  const { id } = created.data.request;
  const signed = await call("PUT", `/api/requests/${id}/status`, "director", { status: SIGNED, nextRoleCode: "DIRECTOR" });
  assert.equal(signed.status, 200);

  const find = async (user) =>
    (await call("GET", "/api/documents", user)).data.documents.find((item) => item.sourceRequestId === id);
  const document = await find("teacher");
  assert.equal(document?.category, "statements");
  assert.equal(await find("hr"), undefined);
  assert.equal((await call("GET", `/api/documents/${document.id}`, "hr")).status, 403);

  const hrId = store.readDb().users.find((user) => user.username === "hr").id;
  const assigned = await call("POST", `/api/documents/${document.id}/assign`, "director", {
    recipientId: hrId,
    assignmentType: "execution",
    comment: "Ички тапшырма",
  });
  assert.equal(assigned.status, 201);

  // Every answer that carries the document hides the task from the author.
  const opened = await call("POST", `/api/documents/${document.id}/generate-pdf`, "teacher", {});
  assert.equal(opened.status, 200);
  const single = await call("GET", `/api/documents/${document.id}`, "teacher");
  for (const seen of [await find("teacher"), single.data.document, opened.data.document]) {
    assert.deepEqual(seen.assignments, []);
  }
  assert.equal((await find("hr")).assignments.length, 1);
  assert.equal((await find("director")).assignments.length, 1);

  // Seeing the document gives no right to change or delete it.
  assert.equal((await call("DELETE", `/api/documents/${document.id}`, "teacher")).status, 403);
  assert.equal((await call("PATCH", `/api/documents/${document.id}/status`, "teacher", { status: "completed" })).status, 403);
});
