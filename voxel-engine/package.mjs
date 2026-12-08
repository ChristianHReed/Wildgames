// Packs this folder into voxel-engine-<version>.zip to hand to someone: the engine, its types and bundles (dist/),
// the examples, the farm demo (source and built page) and the docs. Run `npm run package` (it builds first).
// Plain Node, no zip tool needed.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { deflateRawSync, crc32 } from "node:zlib";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const name = `voxel-engine-${version}.zip`;
const skip = (rel) => rel === "node_modules" || rel === "package-lock.json" || rel.startsWith(".") || /^voxel-engine-.*\.zip$/.test(rel);

const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir).sort()) {
    const full = join(dir, e), rel = relative(root, full).replaceAll("\\", "/");
    if (skip(rel)) continue;
    if (statSync(full).isDirectory()) walk(full); else files.push(rel);
  }
})(root);

// a zip: one local header + data per file, then the central directory
const parts = [], central = [];
let offset = 0;
const d = new Date(), dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
for (const rel of files) {
  const data = readFileSync(join(root, rel)), packed = deflateRawSync(data, { level: 9 });
  const path = Buffer.from(`voxel-engine/${rel}`), crc = crc32(data);
  const head = Buffer.alloc(30);
  head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x800, 6); head.writeUInt16LE(8, 8);
  head.writeUInt16LE(dosTime, 10); head.writeUInt16LE(dosDate, 12); head.writeUInt32LE(crc, 14);
  head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(path.length, 26);
  const dir = Buffer.alloc(46);
  dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(20, 4); dir.writeUInt16LE(20, 6); dir.writeUInt16LE(0x800, 8);
  dir.writeUInt16LE(8, 10); dir.writeUInt16LE(dosTime, 12); dir.writeUInt16LE(dosDate, 14); dir.writeUInt32LE(crc, 16);
  dir.writeUInt32LE(packed.length, 20); dir.writeUInt32LE(data.length, 24); dir.writeUInt16LE(path.length, 28);
  dir.writeUInt32LE(offset, 42);
  parts.push(head, path, packed); central.push(dir, path);
  offset += head.length + path.length + packed.length;
}
const cd = Buffer.concat(central), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
writeFileSync(join(root, name), Buffer.concat([...parts, cd, end]));
console.log(`wrote ${name}: ${files.length} files, ${(offset / 1024).toFixed(0)} KB`);
