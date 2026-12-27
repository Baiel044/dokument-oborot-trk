const test = require("node:test");
const assert = require("node:assert/strict");
const { collectReminders } = require("../src/utils/reminders");

// 09:30 in Bishkek (UTC+6) on the given day.
const at = (date, hour = 9) => new Date(`${date}T${String(hour - 6).padStart(2, "0")}:30:00.000Z`);

function makeDb() {
  return {
    users: [
      { id: "u_dir", fullName: "Директор", roleCode: "DIRECTOR", status: "active" },
      { id: "u_t", fullName: "Мугалим", roleCode: "TEACHER", status: "active" },
    ],
    documents: [
      {
        id: "doc_1",
        title: "Буйрук",
        assignments: [
          { id: "as_1", senderId: "u_dir", recipientId: "u_t", assignmentType: "execution", status: "sent", dueDate: "2026-12-10" },
          { id: "as_2", senderId: "u_dir", recipientId: "u_t", assignmentType: "execution", status: "completed", dueDate: "2026-12-01" },
        ],
      },
    ],
    requests: [
      { id: "req_1", documentTitle: "Арыз", status: "Директор карап жатат", dueDate: "2026-12-10" },
      { id: "req_2", documentTitle: "Бекитилген", status: "Директор кол койду", dueDate: "2026-12-01" },
    ],
  };
}

const who = (list) => list.map((item) => `${item.userId}:${item.kind}`).sort();

test("nothing is sent before the working day starts or while the due date is far", () => {
  const db = makeDb();
  assert.deepEqual(collectReminders(db, at("2026-12-09", 8)), []);
  assert.deepEqual(collectReminders(db, at("2026-12-05")), []);
});

test("one day before and on the due day each reminder is sent once", () => {
  const db = makeDb();
  assert.deepEqual(who(collectReminders(db, at("2026-12-09"))), ["u_dir:soon", "u_t:soon"]);
  assert.deepEqual(collectReminders(db, at("2026-12-09", 15)), [], "the same reminder is not sent twice");
  assert.deepEqual(who(collectReminders(db, at("2026-12-10"))), ["u_dir:today", "u_t:today"]);
});

test("an overdue item is reminded daily; the sender hears about it on the first day only", () => {
  const db = makeDb();
  assert.deepEqual(who(collectReminders(db, at("2026-12-11"))), ["u_dir:overdue", "u_dir:overdue-sender", "u_t:overdue"]);
  assert.deepEqual(collectReminders(db, at("2026-12-11", 16)), []);
  assert.deepEqual(who(collectReminders(db, at("2026-12-12"))), ["u_dir:overdue", "u_t:overdue"]);
});

test("finished work and inactive directors get no reminders", () => {
  const db = makeDb();
  db.documents[0].assignments[0].status = "completed";
  db.requests[0].status = "Аткарылды";
  assert.deepEqual(collectReminders(db, at("2026-12-11")), []);

  const blocked = makeDb();
  blocked.users[0].status = "blocked";
  assert.deepEqual(who(collectReminders(blocked, at("2026-12-11"))), ["u_t:overdue"]);
});

test("reminders are written as notifications with a text and a link", () => {
  const [reminder] = collectReminders(makeDb(), at("2026-12-11")).filter((item) => item.userId === "u_t");
  assert.match(reminder.notification.title, /мөөнөт/i);
  assert.match(reminder.notification.text, /10\.12\.2026/);
  assert.equal(reminder.notification.targetPath, "/documents?document=doc_1");
});

test("administrators are reminded weekly once a month has passed without a backup download", () => {
  const { collectBackupReminders } = require("../src/utils/reminders");
  const db = {
    users: [
      { id: "u_admin", roleCode: "ADMIN", status: "active" },
      { id: "u_old_admin", roleCode: "ADMIN", status: "blocked" },
      { id: "u_t", roleCode: "TEACHER", status: "active" },
    ],
  };

  // The first check only starts counting.
  assert.deepEqual(collectBackupReminders(db, at("2026-12-01")), []);
  assert.ok(db.backupStatus.trackingSince);
  assert.deepEqual(collectBackupReminders(db, at("2026-12-30")), [], "29 days are not a month yet");

  const due = collectBackupReminders(db, at("2026-12-31"));
  assert.deepEqual(who(due), ["u_admin:backup"]);
  assert.match(due[0].notification.title, /backup/i);
  assert.equal(due[0].notification.targetPath, "/admin?tab=system");
  assert.deepEqual(collectBackupReminders(db, at("2027-01-06")), [], "not again within a week");
  assert.deepEqual(who(collectBackupReminders(db, at("2027-01-07"))), ["u_admin:backup"]);

  db.backupStatus.lastDownloadedAt = at("2027-01-08").toISOString();
  assert.deepEqual(collectBackupReminders(db, at("2027-01-20")), [], "a fresh download stops the reminders");
});
