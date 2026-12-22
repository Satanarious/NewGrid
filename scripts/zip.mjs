// Small, dependency-free ZIP writer/reader for NewGrid's release packages.
// Supports the store and deflate methods used here, UTF-8 paths, and ZIP64-free
// extension bundles (well below the classic ZIP size and entry-count limits).
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const CRC_TABLE = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  return crc >>> 0;
});

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

function sourceFiles(root, directory = '') {
  const current = join(root, directory);
  const output = [];
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    const name = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) output.push(...sourceFiles(root, name));
    else if (entry.isFile()) output.push(name);
  }
  return output.sort();
}

export function zipDirectory(source, output) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const names = sourceFiles(source);

  for (const name of names) {
    const path = join(source, ...name.split('/'));
    const raw = readFileSync(path);
    const deflated = deflateRawSync(raw, { level: 9 });
    const method = deflated.length < raw.length ? 8 : 0;
    const compressed = method === 8 ? deflated : raw;
    const nameBytes = Buffer.from(name, 'utf8');
    const checksum = crc32(raw);
    const { time, day } = dosDateTime(statSync(path).mtime);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    localParts.push(local, nameBytes, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(day, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, Buffer.concat([...localParts, centralDirectory, end]));
}

export function extractZip(archivePath, destination) {
  const archive = readFileSync(archivePath);
  let endOffset = -1;
  for (let offset = archive.length - 22; offset >= Math.max(0, archive.length - 65557); offset--) {
    if (archive.readUInt32LE(offset) === 0x06054b50) { endOffset = offset; break; }
  }
  if (endOffset < 0) throw new Error('Invalid ZIP: end record not found.');
  const count = archive.readUInt16LE(endOffset + 10);
  let centralOffset = archive.readUInt32LE(endOffset + 16);
  const root = resolve(destination);

  for (let entry = 0; entry < count; entry++) {
    if (archive.readUInt32LE(centralOffset) !== 0x02014b50) throw new Error('Invalid ZIP central directory.');
    const flags = archive.readUInt16LE(centralOffset + 8);
    const method = archive.readUInt16LE(centralOffset + 10);
    const expectedCrc = archive.readUInt32LE(centralOffset + 16);
    const compressedSize = archive.readUInt32LE(centralOffset + 20);
    const rawSize = archive.readUInt32LE(centralOffset + 24);
    const nameLength = archive.readUInt16LE(centralOffset + 28);
    const extraLength = archive.readUInt16LE(centralOffset + 30);
    const commentLength = archive.readUInt16LE(centralOffset + 32);
    const localOffset = archive.readUInt32LE(centralOffset + 42);
    const name = archive.subarray(centralOffset + 46, centralOffset + 46 + nameLength).toString('utf8');
    if (flags & 1 || name.includes('\\') || name.startsWith('/') || /^[a-z]:/i.test(name) || name.split('/').includes('..')) throw new Error(`Unsafe ZIP entry: ${name}`);

    if (!name.endsWith('/')) {
      if (archive.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('Invalid ZIP local header.');
      const localNameLength = archive.readUInt16LE(localOffset + 26);
      const localExtraLength = archive.readUInt16LE(localOffset + 28);
      const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = archive.subarray(dataOffset, dataOffset + compressedSize);
      const raw = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed) : null;
      if (!raw || raw.length !== rawSize || crc32(raw) !== expectedCrc) throw new Error(`Invalid ZIP payload: ${name}`);
      const output = resolve(root, ...name.split('/'));
      if (output !== root && !output.startsWith(root + sep)) throw new Error(`Unsafe ZIP destination: ${name}`);
      mkdirSync(dirname(output), { recursive: true });
      writeFileSync(output, raw);
    }
    centralOffset += 46 + nameLength + extraLength + commentLength;
  }
}
