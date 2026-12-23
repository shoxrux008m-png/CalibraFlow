import { createClient } from '@supabase/supabase-js';
import { mkdir, writeFile, realpath, readdir, readFile } from 'node:fs/promises';
import { resolve, relative, join, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const required = ['CALIBRA_BACKUP_DIR','SUPABASE_DB_URL','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
for (const key of required) if (!process.env[key]) throw new Error('Missing environment variable ' + key);
const root = await realpath(fileURLToPath(new URL('..', import.meta.url)));
const target = resolve(process.env.CALIBRA_BACKUP_DIR);
const rel = relative(root,target);
if (!rel || (!rel.startsWith('..') && !isAbsolute(rel))) throw new Error('Choose a backup directory outside the repository.');
await mkdir(target,{recursive:true,mode:0o700});
const actual = await realpath(target);
const actualRel = relative(root,actual);
if (!actualRel || (!actualRel.startsWith('..') && !isAbsolute(actualRel))) throw new Error('Backup directory resolves inside the repository.');
const dir = join(actual, new Date().toISOString().replace(/[:.]/g,'-'));
await mkdir(dir,{mode:0o700});
const cli = process.env.SUPABASE_CLI || 'supabase';
for (const [name, flags] of [
  ['roles.sql',['--role-only']],
  ['schema.sql',[]],
  ['data.sql',['--data-only','--use-copy','-x','storage.buckets_vectors','-x','storage.vector_indexes']]
]) {
  const result = spawnSync(cli,['db','dump','--db-url',process.env.SUPABASE_DB_URL,'--file',join(dir,name),...flags],{encoding:'utf8',windowsHide:true,maxBuffer:20*1024*1024});
  if (result.status !== 0) throw new Error('Database dump failed for ' + name + '. Check CLI, Docker and database access.');
}
const db = createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const files = [];
const safe = s => s && s !== '.' && s !== '..' && !/[\\/]/.test(s);
async function copyFolder(prefix = '') {
  for (let offset=0;;offset+=100) {
    const {data,error} = await db.storage.from('certificates').list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
    if (error) throw new Error('Storage listing failed.');
    for (const entry of data) {
      if (!safe(entry.name)) throw new Error('Unsafe object name.');
      const path = prefix ? prefix + '/' + entry.name : entry.name;
      if (!entry.id) { await copyFolder(path); continue; }
      const {data:blob,error:downloadError} = await db.storage.from('certificates').download(path);
      if (downloadError || !blob) throw new Error('Storage download failed.');
      const local = join(dir,'storage',...path.split('/'));
      await mkdir(resolve(local,'..'),{recursive:true,mode:0o700});
      await writeFile(local,Buffer.from(await blob.arrayBuffer()),{mode:0o600});
      files.push(path);
    }
    if (data.length < 100) break;
  }
}
await copyFolder();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const hashes = {};
for (const name of ['roles.sql','schema.sql','data.sql',...files.map(p => 'storage/' + p)]) hashes[name] = hash(await readFile(join(dir,...name.split('/'))));
await writeFile(join(dir,'manifest.json'),JSON.stringify({version:1,created_at:new Date().toISOString(),source_host:new URL(process.env.SUPABASE_URL).host,files,sha256:hashes},null,2),{mode:0o600});
console.log('Backup completed. Store the directory in restricted, encrypted storage.');
