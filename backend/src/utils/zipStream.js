const fs = require("fs");
const zlib = require("zlib");

/*
 * Writes a ZIP archive to a stream without loading files into memory. Files are stored as they are
 * (most uploads are already compressed PDFs and images); each entry's CRC and size follow its data
 * in a data descriptor, so every file is read once. Archives and entries must stay under 4 GB.
 */

const UTF8_NAMES_AND_DESCRIPTOR = 0x0808;

function dosDateTime(date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

function write(stream, buffer) {
  return new Promise((resolve, reject) => {
    if (stream.write(buffer)) {
      resolve();
      return;
    }
    stream.once("drain", resolve);
    stream.once("error", reject);
  });
}

/** entries: [{ name: "uploads/a.pdf", path: "/abs/a.pdf" }] */
async function writeZip(stream, entries, now = new Date()) {
  const { time, day } = dosDateTime(now);
  const central = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(UTF8_NAMES_AND_DESCRIPTOR, 6);
    header.writeUInt16LE(0, 8); // stored
    header.writeUInt16LE(time, 10);
    header.writeUInt16LE(day, 12);
    header.writeUInt16LE(name.length, 26);
    await write(stream, Buffer.concat([header, name]));

    let crc = 0;
    let size = 0;
    for await (const chunk of fs.createReadStream(entry.path)) {
      crc = zlib.crc32(chunk, crc);
      size += chunk.length;
      await write(stream, chunk);
    }

    const descriptor = Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50, 0);
    descriptor.writeUInt32LE(crc, 4);
    descriptor.writeUInt32LE(size, 8);
    descriptor.writeUInt32LE(size, 12);
    await write(stream, descriptor);

    central.push({ name, crc, size, offset, time, day });
    offset += header.length + name.length + size + descriptor.length;
  }

  const records = central.map((item) => {
    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(20, 4);
    record.writeUInt16LE(20, 6);
    record.writeUInt16LE(UTF8_NAMES_AND_DESCRIPTOR, 8);
    record.writeUInt16LE(0, 10);
    record.writeUInt16LE(item.time, 12);
    record.writeUInt16LE(item.day, 14);
    record.writeUInt32LE(item.crc, 16);
    record.writeUInt32LE(item.size, 20);
    record.writeUInt32LE(item.size, 24);
    record.writeUInt16LE(item.name.length, 28);
    record.writeUInt32LE(item.offset, 42);
    return Buffer.concat([record, item.name]);
  });
  const directory = Buffer.concat(records);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  await write(stream, Buffer.concat([directory, end]));
}

module.exports = { writeZip };
