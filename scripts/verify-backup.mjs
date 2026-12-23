import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
const dir = process.argv[2] && resolve(process.argv[2]);
if (!dir) throw new Error('Pass the backup directory.');
const manifest = JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
for (const [name,expected] of Object.entries(manifest.sha256)) {
  if (name.split('/').some(p => !p || p === '.' || p === '..' || p.includes('\\'))) throw new Error('Unsafe manifest path.');
  const actual = createHash('sha256').update(await readFile(join(dir,...name.split('/')))).digest('hex');
  if (actual !== expected) throw new Error('Checksum mismatch: ' + name);
}
console.log('All backup checksums match.');
