const {
  assignmentDeadlineState,
  collegeDate,
  collegeHour,
  formatDueDate,
  requestDeadlineState,
} = require("./deadlines");

// Reminders wait for the working day to start in Bishkek.
const WORKDAY_START_HOUR = 9;
const CHECK_EVERY_MS = 60 * 60 * 1000;

function daysLate(dueDate, today) {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 86400000);
}

function reminderText(kind, what, dueDate, today) {
  const due = formatDueDate(dueDate);
  if (kind === "soon") {
    return { title: "Мөөнөткө 1 күн калды", text: `${what}. Аткаруу мөөнөтү: ${due} (эртең).` };
  }
  if (kind === "today") {
    return { title: "Бүгүн мөөнөттүн акыркы күнү", text: `${what}. Аткаруу мөөнөтү: ${due} (бүгүн).` };
  }
  const late = daysLate(dueDate, today);
  return { title: "Мөөнөтү өтүп кетти", text: `${what}. Мөөнөтү ${due} болчу, ${late} күн кечигүүдө.` };
}

/**
 * Decides which reminder each person gets now and marks it as sent on the item, so it goes out once:
 * one day before, on the due day, and every day while overdue. Whoever gave a task also hears,
 * on its first overdue day, that it is late. Returns [{ userId, kind, notification }].
 */
function collectReminders(db, now = new Date()) {
  if (collegeHour(now) < WORKDAY_START_HOUR) {
    return [];
  }
  const today = collegeDate(now);
  const activeIds = new Set(db.users.filter((user) => user.status === "active").map((user) => user.id));
  const directorIds = db.users
    .filter((user) => user.roleCode === "DIRECTOR" && activeIds.has(user.id))
    .map((user) => user.id);
  const reminders = [];

  function remind(item, state, { userIds, senderIds = [], what, targetPath }) {
    if (!["soon", "today", "overdue"].includes(state)) {
      return;
    }
    item.reminders = item.reminders || {};
    // "soon" and "today" are keyed by the due date, "overdue" by the day it was sent.
    const key = state === "overdue" ? today : item.dueDate;
    if (item.reminders[state] === key) {
      return;
    }
    const firstOverdue = state === "overdue" && !item.reminders.overdue;
    item.reminders[state] = key;

    const { title, text } = reminderText(state, what, item.dueDate, today);
    userIds
      .filter((userId) => activeIds.has(userId))
      .forEach((userId) => reminders.push({ userId, kind: state, notification: { userId, title, text, targetPath } }));
    if (firstOverdue) {
      senderIds
        .filter((userId) => activeIds.has(userId))
        .forEach((userId) =>
          reminders.push({
            userId,
            kind: "overdue-sender",
            notification: { userId, title: "Тапшырманын мөөнөтү өттү", text, targetPath },
          })
        );
    }
  }

  (db.documents || []).forEach((document) => {
    (document.assignments || []).forEach((assignment) => {
      remind(assignment, assignmentDeadlineState(assignment, today), {
        userIds: [assignment.recipientId],
        senderIds: [assignment.senderId],
        what: `«${document.title}» документи боюнча тапшырма`,
        targetPath: `/documents?document=${encodeURIComponent(document.id)}`,
      });
    });
  });

  (db.requests || []).forEach((request) => {
    remind(request, requestDeadlineState(request, today), {
      userIds: directorIds,
      what: `«${request.documentTitle || request.type || "Арыз"}» арызы каралышы керек`,
      targetPath: "/requests",
    });
  });

  return reminders;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const BACKUP_DOWNLOAD_EVERY_DAYS = 30;
const BACKUP_REMIND_EVERY_DAYS = 7;

/**
 * Backups also live on the server's own disk, so administrators are asked to download a copy:
 * once 30 days have passed since the last download (or since this check first ran), and then
 * weekly until they do. The state is kept in db.backupStatus.
 */
function collectBackupReminders(db, now = new Date()) {
  if (collegeHour(now) < WORKDAY_START_HOUR) {
    return [];
  }
  const status = db.backupStatus || {};
  if (!status.lastDownloadedAt && !status.trackingSince) {
    db.backupStatus = { ...status, trackingSince: now.toISOString() };
    return [];
  }
  const since = Date.parse(status.lastDownloadedAt || status.trackingSince);
  const lastReminder = status.lastReminderAt ? Date.parse(status.lastReminderAt) : 0;
  const lastReminderCounts = lastReminder > since;
  if (now - since < BACKUP_DOWNLOAD_EVERY_DAYS * DAY_MS) {
    return [];
  }
  if (lastReminderCounts && now - lastReminder < BACKUP_REMIND_EVERY_DAYS * DAY_MS) {
    return [];
  }

  db.backupStatus = { ...status, lastReminderAt: now.toISOString() };
  const days = Math.floor((now - since) / DAY_MS);
  const text = status.lastDownloadedAt
    ? `Backup акыркы жолу ${days} күн мурун жүктөлүп алынган. Админ панелинен жаңы көчүрмөнү компьютерге жүктөп алыңыз.`
    : "Backup али бир да жолу жүктөлүп алына элек. Админ панелинен көчүрмөнү компьютерге жүктөп алыңыз.";
  return db.users
    .filter((user) => user.roleCode === "ADMIN" && user.status === "active")
    .map((user) => ({
      userId: user.id,
      kind: "backup",
      notification: { userId: user.id, title: "Backup'ты жүктөп алуу убактысы келди", text, targetPath: "/admin?tab=system" },
    }));
}

/** Sends the reminders that are due now as notifications (the Telegram bot forwards them too). */
function runReminders({ readDb, writeDb, createId }, now = new Date()) {
  const db = readDb();
  const backupStatusBefore = JSON.stringify(db.backupStatus || null);
  const reminders = [...collectReminders(db, now), ...collectBackupReminders(db, now)];
  if (!reminders.length) {
    // The backup check may have started counting; that has to be saved too.
    if (JSON.stringify(db.backupStatus || null) !== backupStatusBefore) {
      writeDb(db);
    }
    return 0;
  }
  const createdAt = now.toISOString();
  reminders.forEach(({ notification }) => {
    db.notifications.unshift({ id: createId("notif"), ...notification, isRead: false, createdAt });
  });
  writeDb(db);
  return reminders.length;
}

function scheduleReminders(storage) {
  const tick = () => {
    try {
      const sent = runReminders(storage);
      if (sent) {
        console.log(`[reminders] ${sent} reminder(s) sent`);
      }
    } catch (error) {
      console.error("[reminders] failed:", error.message);
    }
  };
  tick();
  const timer = setInterval(tick, CHECK_EVERY_MS);
  timer.unref();
  return timer;
}

module.exports = { collectBackupReminders, collectReminders, runReminders, scheduleReminders };
