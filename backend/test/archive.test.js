const test = require("node:test");
const assert = require("node:assert/strict");
const { academicYear, buildArchive, listArchivePeople } = require("../src/utils/archive");

test("the academic year runs from September to August in college time", () => {
  assert.equal(academicYear("2026-09-01T00:00:00.000Z"), "2026–2027");
  assert.equal(academicYear("2026-08-31T17:59:00.000Z"), "2025–2026");
  assert.equal(academicYear("2026-08-31T18:30:00.000Z"), "2026–2027", "midnight in Bishkek is already September");
  assert.equal(academicYear("2027-01-15T10:00:00.000Z"), "2026–2027");
});

function makeDb() {
  return {
    users: [
      { id: "u_t", fullName: "Бактыбек уулу Байэл", roleCode: "TEACHER", status: "active" },
      { id: "u_d", fullName: "Дуйшенов Канат", roleCode: "DIRECTOR", status: "active" },
      { id: "u_x", fullName: "Өчүрүлгөн", roleCode: "TEACHER", status: "blocked" },
    ],
    requests: [
      {
        id: "req_1", userId: "u_t", type: "Өргүүгө арыз", documentTitle: "Өргүү", status: "Директор кол койду",
        createdAt: "2026-10-01T04:00:00.000Z",
        attachment: { fileName: "арыз.pdf", filePath: "/uploads/a.pdf" },
        directorSignature: { signedAt: "2026-10-02T04:00:00.000Z" },
        officialDocument: { documentNumber: "№1/3", filePath: "/uploads/official.pdf", originalTitle: "Өргүү.pdf" },
      },
      { id: "req_2", userId: "u_t", type: "Кызматтык кат", documentTitle: "Долбоор", status: "Долбоор", createdAt: "2026-10-03T04:00:00.000Z" },
      { id: "req_3", userId: "u_t", type: "Кызматтык кат", documentTitle: "Өткөн жылкы", status: "Директор карап жатат", createdAt: "2026-03-01T04:00:00.000Z" },
      { id: "req_4", userId: "u_d", type: "Кызматтык кат", documentTitle: "Башканыкы", status: "Директор карап жатат", createdAt: "2026-10-01T04:00:00.000Z" },
    ],
    documents: [
      { id: "doc_1", title: "Менин планым", uploadedBy: "u_t", filePath: "/uploads/plan.docx", fileName: "plan.docx", createdAt: "2026-09-10T04:00:00.000Z" },
      {
        id: "doc_2", title: "Буйрук №5", uploadedBy: "u_d", documentNumber: "№2/5", createdAt: "2026-11-01T04:00:00.000Z",
        officialPdf: { filePath: "/uploads/order.pdf", originalTitle: "Буйрук.pdf" },
        assignments: [
          { id: "as_1", senderId: "u_d", recipientId: "u_t", assignmentType: "execution", status: "sent", dueDate: "2026-11-10", createdAt: "2026-11-02T04:00:00.000Z" },
        ],
      },
    ],
  };
}

test("sent: the employee's own requests (without drafts) and uploaded documents, by academic year", () => {
  const archive = buildArchive(makeDb(), "u_t");
  assert.equal(archive.user.fullName, "Бактыбек уулу Байэл");
  assert.deepEqual(
    archive.sent.map((item) => [item.kind, item.id, item.academicYear]),
    [
      ["request", "req_1", "2026–2027"],
      ["document", "doc_1", "2026–2027"],
      ["request", "req_3", "2025–2026"],
    ],
    "newest first; the draft and other people's requests are left out"
  );
  assert.deepEqual(archive.sent[0].files, [{ label: "арыз.pdf", filePath: "/uploads/a.pdf" }]);
  assert.equal(archive.sent[0].link, "/requests?request=req_1");
});

test("received: tasks sent to the employee and the official PDFs of their signed requests", () => {
  const archive = buildArchive(makeDb(), "u_t");
  assert.deepEqual(
    archive.received.map((item) => [item.kind, item.id]),
    [
      ["assignment", "as_1"],
      ["official", "req_1"],
    ]
  );
  const [task, official] = archive.received;
  assert.equal(task.title, "Буйрук №5");
  assert.equal(task.from, "Дуйшенов Канат");
  assert.equal(task.dueDate, "2026-11-10");
  assert.deepEqual(task.files, [{ label: "Буйрук.pdf", filePath: "/uploads/order.pdf" }]);
  assert.equal(official.number, "№1/3");
  assert.equal(official.date, "2026-10-02T04:00:00.000Z");
});

test("the people list counts each active employee's archive", () => {
  const people = listArchivePeople(makeDb());
  assert.deepEqual(
    people.map((person) => [person.id, person.sent, person.received]),
    [
      ["u_t", 3, 2],
      ["u_d", 2, 0],
    ]
  );
});

test("an unknown user has no archive", () => {
  assert.equal(buildArchive(makeDb(), "nobody"), null);
});
