// Only run against a dedicated synthetic Supabase test project.
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
if (process.env.CALIBRA_LIVE_TEST !== 'YES') throw new Error('Set CALIBRA_LIVE_TEST=YES only for an isolated synthetic project.');
const names = ['OWNER_A','OWNER_B','CLIENT_A','CLIENT_B'];
for (const key of ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','CALIBRA_TEST_EQUIPMENT_A',...names.flatMap(n => ['TEST_'+n+'_EMAIL','TEST_'+n+'_PASSWORD'])])
  if (!process.env[key]) throw new Error('Missing environment variable ' + key);
const clients = {};
for (const name of names) {
  const db = createClient(process.env.SUPABASE_URL,process.env.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error} = await db.auth.signInWithPassword({email:process.env['TEST_'+name+'_EMAIL'],password:process.env['TEST_'+name+'_PASSWORD']});
  if (error) throw new Error('Sign-in failed for ' + name);
  clients[name] = db;
}
const membership = async db => {
  const {data,error} = await db.from('memberships').select('*').single();
  if (error) throw new Error('Membership unavailable.'); return data;
};
const [ownerA,ownerB,clientA,clientB] = await Promise.all(names.map(n => membership(clients[n])));
assert.equal(ownerA.laboratory_id,clientA.laboratory_id);
assert.equal(ownerA.laboratory_id,clientB.laboratory_id);
assert.notEqual(ownerA.laboratory_id,ownerB.laboratory_id);
assert.notEqual(clientA.client_id,clientB.client_id);
const equipment = process.env.CALIBRA_TEST_EQUIPMENT_A;
const {data:item,error:itemError} = await clients.OWNER_A.from('equipment').select('*').eq('id',equipment).single();
assert.ifError(itemError); assert.equal(item.client_id,clientA.client_id); assert.ok(!item.archived_at);
const cross = await clients.OWNER_B.from('equipment').select('id').eq('id',equipment);
assert.ifError(cross.error); assert.equal(cross.data.length,0);
const denied = await clients.CLIENT_A.from('clients').insert({laboratory_id:ownerA.laboratory_id,name:'Forbidden synthetic test'});
assert.ok(denied.error,'Client must not insert');
async function invoke(db,form) { return db.functions.invoke('certificates',{body:form}); }
async function sign(db,id) { const f = new FormData(); f.set('action','sign'); f.set('id',id); return invoke(db,f); }
const make = (date,file) => {
  const f = new FormData(); f.set('action','create'); f.set('laboratory_id',ownerA.laboratory_id);
  f.set('equipment_id',equipment); f.set('calibrated_on',date); f.set('certificate_number','SYNTHETIC-SECURITY-TEST');
  if (file) f.set('file',file,'test.pdf'); return f;
};
const invalid = await invoke(clients.OWNER_A,make('2020-01-01',new Blob(['not a PDF'],{type:'application/pdf'})));
assert.ok(invalid.error,'Invalid signature must be rejected');
const future = await invoke(clients.OWNER_A,make('2999-01-01'));
assert.ok(future.error,'Future dates must be rejected');
const forbidden = await invoke(clients.CLIENT_A,make('2020-01-01'));
assert.ok(forbidden.error,'Client must not create calibrations');
const created = await invoke(clients.OWNER_A,make('2020-01-01',new Blob(['%PDF-1.4\\nSynthetic test\\n%%EOF'],{type:'application/pdf'})));
if (created.error || !created.data?.id) throw new Error('Synthetic calibration creation failed.');
const record = created.data.id;
let moved = false;
try {
  const allowed = await sign(clients.CLIENT_A,record); assert.ifError(allowed.error); assert.ok(allowed.data.url);
  assert.ok((await sign(clients.CLIENT_B,record)).error);
  assert.ok((await sign(clients.OWNER_B,record)).error);
  const {error} = await clients.OWNER_A.from('equipment').update({client_id:clientB.client_id}).eq('id',equipment);
  assert.ifError(error); moved = true;
  assert.ok((await sign(clients.CLIENT_B,record)).error,'New client must not see old PDF');
} finally {
  if (moved) {
    const {error} = await clients.OWNER_A.from('equipment').update({client_id:clientA.client_id}).eq('id',equipment);
    if (error) throw new Error('Restore the synthetic equipment assignment manually.');
  }
  const {error} = await clients.OWNER_A.rpc('void_calibration',{p_id:record,p_reason:'Synthetic security test completed'});
  if (error) throw new Error('Void the synthetic test record manually.');
}
assert.ok((await sign(clients.CLIENT_A,record)).error,'Voided PDF must be hidden');
console.log('Live synthetic authorization checks passed. The voided test record is retained.');
