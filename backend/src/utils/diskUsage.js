const fs = require("fs");
const path = require("path");
const { BACKUP_DIR, DATA_DIR, DB_FILE, UPLOAD_DIR } = require("./config");

/** Size and free space of the disk (Railway volume) the data is on. */
function getDiskUsage() {
  const { bsize, blocks, bfree, bavail } = fs.statfsSync(DATA_DIR);
  const usedBytes = (blocks - bfree) * bsize;
  const freeBytes = bavail * bsize;
  return {
    totalBytes: usedBytes + freeBytes,
    usedBytes,
    freeBytes,
    usedPercent: usedBytes + freeBytes ? Math.round((usedBytes / (usedBytes + freeBytes)) * 100) : 0,
  };
}

function directorySize(directory) {
  if (!fs.existsSync(directory)) {
    return 0;
  }
  return fs.readdirSync(directory, { withFileTypes: true }).reduce((total, item) => {
    const fullPath = path.join(directory, item.name);
    if (item.isDirectory()) {
      return total + directorySize(fullPath);
    }
    return total + (fs.statSync(fullPath, { throwIfNoEntry: false })?.size || 0);
  }, 0);
}

function getDataSizes() {
  // The database may have journal files next to it.
  const databaseBytes = ["", "-wal", "-shm", "-journal"].reduce(
    (total, suffix) => total + (fs.statSync(DB_FILE + suffix, { throwIfNoEntry: false })?.size || 0),
    0
  );
  return { databaseBytes, uploadsBytes: directorySize(UPLOAD_DIR), backupsBytes: directorySize(BACKUP_DIR) };
}

module.exports = { getDataSizes, getDiskUsage };
