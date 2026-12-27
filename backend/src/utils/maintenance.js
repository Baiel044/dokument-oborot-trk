const { AUDIT_KEEP_DAYS } = require("./config");
const { getDiskUsage } = require("./diskUsage");

const DAY_MS = 24 * 60 * 60 * 1000;
// Percent of the disk, and how often administrators are told about it.
const DISK_WARNINGS = [
  { percent: 90, everyDays: 1 },
  { percent: 80, everyDays: 7 },
];

/** Warns administrators in time: a full disk stops uploads, backups and the database itself. */
function warnAboutDisk({ readDb, writeDb, createId }, now, { usedPercent, freeBytes }) {
  const warning = DISK_WARNINGS.find((item) => usedPercent >= item.percent);
  if (!warning) {
    return false;
  }

  const db = readDb();
  const last = db.diskWarning || {};
  // Moving from 80% to 90% is reported at once.
  if (last.percent >= warning.percent && now - Date.parse(last.sentAt) < warning.everyDays * DAY_MS) {
    return false;
  }

  db.diskWarning = { percent: warning.percent, sentAt: now.toISOString() };
  db.users
    .filter((user) => user.roleCode === "ADMIN" && user.status === "active")
    .forEach((user) => {
      db.notifications.unshift({
        id: createId("notif"),
        userId: user.id,
        title: "Сервердин диски толуп баратат",
        text: `Дисктин ${usedPercent}% толду, ${Math.round(freeBytes / 1024 / 1024)} МБ бош орун калды. Backup'ты жүктөп алып, дискти чоңойтуңуз же керексиз документтерди өчүрүңүз.`,
        targetPath: "/admin?tab=system",
        isRead: false,
        createdAt: now.toISOString(),
      });
    });
  writeDb(db);
  return true;
}

function runMaintenance(storage, now = new Date(), diskUsage = getDiskUsage()) {
  const removedLogs =
    AUDIT_KEEP_DAYS > 0
      ? storage.removeAuditLogsBefore(new Date(now.getTime() - AUDIT_KEEP_DAYS * DAY_MS).toISOString())
      : 0;
  return { removedLogs, diskWarning: warnAboutDisk(storage, now, diskUsage) };
}

function scheduleMaintenance(storage) {
  const tick = () => {
    try {
      const { removedLogs, diskWarning } = runMaintenance(storage);
      if (removedLogs) console.log(`[maintenance] ${removedLogs} old audit log entries removed`);
      if (diskWarning) console.log("[maintenance] administrators were warned about the disk");
    } catch (error) {
      console.error("[maintenance] failed:", error.message);
    }
  };
  tick();
  const timer = setInterval(tick, DAY_MS);
  timer.unref();
  return timer;
}

module.exports = { runMaintenance, scheduleMaintenance };
