import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
const dir = process.argv[2] && resolve(process.argv[2]);
if (!dir || process.env.RESTORE_TO_ISOLATED_PROJECT !== 'YES' || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)
  throw new Error('Provide an isolated target, backup directory and explicit restore confirmation.');
const manifest = JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
if (new URL(process.env.SUPABASE_URL).host === manifest.source_host) throw new Error('Source and target must differ.');
const db = createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
for (const path of manifest.files) {
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/i.test(path)) throw new Error('Unexpected object path.');
  const bytes = await readFile(join(dir,'storage',...path.split('/')));
  if (createHash('sha256').update(bytes).digest('hex') !== manifest.sha256['storage/' + path]) throw new Error('Checksum mismatch.');
  const {error} = await db.storage.from('certificates').upload(path,bytes,{contentType:'application/pdf',upsert:false});
  if (error) throw new Error('Upload failed; existing files are never overwritten.');
}
console.log('Storage objects restored without overwriting existing files.');
