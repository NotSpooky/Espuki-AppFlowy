// Makes ZIP files for tests, also ones that say something wrong about what they have.

import { crc32, deflateRawSync } from 'node:zlib';

// A ZIP file. Each file in it has a path and a text or bytes, and can say something else about itself, such as another size.
export function zip(files) {
  const [parts, list] = [[], []];
  let start = 0;
  for (const { path, data = '', isPacked = true, ...said } of files) {
    const bytes = Buffer.from(data);
    const packed = isPacked ? deflateRawSync(bytes) : bytes;
    const { flags = 0, method = isPacked ? 8 : 0, code = crc32(bytes), size = bytes.length } = said;
    const name = Buffer.from(path);
    const common = Buffer.alloc(26);
    for (const [place, value] of [[0, 20], [2, flags], [4, method], [22, name.length]]) common.writeUInt16LE(value, place);
    for (const [place, value] of [[10, code], [14, packed.length], [18, size]]) common.writeUInt32LE(value, place);
    const [local, entry] = [Buffer.from('PK\x03\x04'), Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), common, Buffer.alloc(14)])];
    entry.writeUInt32LE(start, 42);
    parts.push(local, common, name, packed);
    list.push(entry, name);
    start += 30 + name.length + packed.length;
  }
  const names = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  for (const place of [8, 10]) end.writeUInt16LE(files.length, place);
  end.writeUInt32LE(names.length, 12);
  end.writeUInt32LE(start, 16);
  return Buffer.concat([...parts, names, end]);
}
