// Reading and writing what lies in the output folder. Each file is written whole or not at all.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export class Cannot extends Error {}   // "couldn't do what was asked": ends with 3

export const idOf = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 12);

export function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

// A missing file gives undefined. A damaged one is reported and left alone.
export function read(file, shape) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return undefined; throw new Cannot(`${file} can't be read: ${e.message}`); }
  let data;
  try { data = JSON.parse(text); }
  catch (e) { throw new Cannot(`${file} is damaged and was left as it is: ${e.message}`); }
  if (shape && !shape(data)) throw new Cannot(`${file} doesn't have the form it should, and was left as it is.`);
  return data;
}
