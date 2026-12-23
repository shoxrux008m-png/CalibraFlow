import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const id = (n:number) => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
test('migration enforces tenant isolation and record integrity in PostgreSQL', async t => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL('./bootstrap.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/202612230001_core.sql',import.meta.url),'utf8'));
    await db.exec("insert into auth.users(id) values " + [1,2,3,4,5].map(n => "('"+id(n)+"')").join(','));
    await db.exec("insert into public.laboratories(id,name,timezone) values ('"+id(10)+"','Lab A','UTC'),('"+id(11)+"','Lab B','Asia/Tashkent')");
    await db.exec("insert into public.clients(id,laboratory_id,name) values ('"+id(20)+"','"+id(10)+"','Client A'),('"+id(21)+"','"+id(10)+"','Client B'),('"+id(22)+"','"+id(11)+"','Client C')");
    await db.exec("insert into public.memberships(user_id,laboratory_id,role,client_id) values " +
      "('"+id(1)+"','"+id(10)+"','owner',null),('"+id(2)+"','"+id(10)+"','staff',null),('"+id(3)+"','"+id(10)+"','client','"+id(20)+"'),('"+id(4)+"','"+id(10)+"','client','"+id(21)+"'),('"+id(5)+"','"+id(11)+"','owner',null)");
    await db.exec("insert into public.equipment(id,laboratory_id,client_id,name,serial_number) values " +
      "('"+id(30)+"','"+id(10)+"','"+id(20)+"','Gauge','S1'),('"+id(31)+"','"+id(10)+"','"+id(21)+"','Meter','S1'),('"+id(32)+"','"+id(11)+"','"+id(22)+"','Other','S1')");
    const commit = (actor:number,lab:number,equipment:number,day:string,due:string) =>
      db.query<{ commit_calibration:string }>("select public.commit_calibration($1,$2,$3,$4,$5,null,null,null)",[id(actor),id(lab),id(equipment),day,due]);
    const record = (await commit(1,10,30,'2020-01-01','2021-01-01')).rows[0].commit_calibration;
    await commit(5,11,32,'2020-01-01','2021-01-01');
    await db.exec("insert into storage.objects(bucket_id,name) values ('certificates','private.pdf')");
    async function asUser<T>(role:string,user:number | null,fn:()=>Promise<T>):Promise<T> {
      await db.exec("reset role; select set_config('request.jwt.claim.sub','"+(user ? id(user) : '')+"',false); set role "+role);
      try { return await fn(); } finally { await db.exec('reset role'); }
    }
    const rows = async (sql:string) => (await db.query(sql)).rows;
    await t.test('staff and owner see only their laboratory', async () => {
      for (const user of [1,2]) await asUser('authenticated',user,async () => {
        assert.equal((await rows('select * from public.equipment')).length,2);
        assert.equal((await rows('select * from public.calibrations')).length,1);
      });
      await asUser('authenticated',5,async () => assert.equal((await rows('select * from public.equipment')).length,1));
    });
    await t.test('clients read only their own records and cannot write', async () => {
      await asUser('authenticated',3,async () => {
        assert.equal((await rows('select * from public.equipment')).length,1);
        assert.equal((await rows('select * from public.calibrations')).length,1);
        assert.equal((await rows('select * from public.audit_events')).length,0);
        await assert.rejects(db.exec("insert into public.clients(laboratory_id,name) values ('"+id(10)+"','Blocked')"));
        await assert.rejects(db.query("select public.void_calibration($1,'bad')",[record]));
        await assert.rejects(commit(3,10,30,'2020-01-01','2021-01-01'));
      });
    });
    await t.test('anonymous users cannot access data or storage', async () => {
      await asUser('anon',null,async () => {
        await assert.rejects(rows('select * from public.equipment'));
        assert.equal((await rows('select * from storage.objects')).length,0);
      });
    });
    await t.test('all user roles are denied direct certificate storage access', async () => {
      for (const user of [1,2,3,4,5]) await asUser('authenticated',user,async () => {
        assert.equal((await rows('select * from storage.objects')).length,0);
        await assert.rejects(db.exec("insert into storage.objects(bucket_id,name) values ('certificates','forged.pdf')"));
      });
    });
    await t.test('cross-lab references, duplicates and invalid dates fail', async () => {
      await assert.rejects(db.exec("insert into public.equipment(laboratory_id,client_id,name,serial_number) values ('"+id(10)+"','"+id(22)+"','Bad','X')"));
      await assert.rejects(db.exec("insert into public.equipment(laboratory_id,client_id,name,serial_number) values ('"+id(10)+"','"+id(20)+"','Bad','S1')"));
      await assert.rejects(commit(1,10,30,'2999-01-01','2999-02-01'));
      await assert.rejects(commit(1,10,30,'2020-01-01','2019-01-01'));
      await assert.rejects(commit(1,11,32,'2020-01-01','2021-01-01'));
    });
    await t.test('transfer preserves original certificate ownership', async () => {
      await asUser('authenticated',2,async () => {
        await db.exec("update public.equipment set client_id='"+id(21)+"', serial_number='S2' where id='"+id(30)+"'");
      });
      await asUser('authenticated',4,async () => {
        assert.equal((await rows("select * from public.equipment where id='"+id(30)+"'")).length,1);
        assert.equal((await rows("select * from public.calibrations where id='"+record+"'")).length,0);
      });
      await asUser('authenticated',3,async () => assert.equal((await rows("select * from public.calibrations where id='"+record+"'")).length,1));
    });
    await t.test('void is reasoned, immutable, audited and hidden from clients', async () => {
      await asUser('authenticated',2,async () => {
        await assert.rejects(db.query("select public.void_calibration($1,'')",[record]));
        await db.query("select public.void_calibration($1,'Incorrect certificate')",[record]);
        await assert.rejects(db.query("select public.void_calibration($1,'Again')",[record]));
        await assert.rejects(db.exec("update public.calibrations set notes='changed'"));
        await assert.rejects(db.exec('delete from public.audit_events'));
        const audits = await rows("select * from public.audit_events where action='void'");
        assert.equal(audits.length,1);
      });
      await asUser('authenticated',3,async () => assert.equal((await rows("select * from public.calibrations where id='"+record+"'")).length,0));
    });
    await t.test('database snapshot restores into a separate local PostgreSQL instance', async () => {
      const snapshot = await db.dumpDataDir();
      const restored = new PGlite({loadDataDir:snapshot});
      try {
        const result = await restored.query<{count:number}>('select count(*)::int as count from public.calibrations');
        assert.equal(result.rows[0].count,2);
        const voids = await restored.query<{count:number}>('select count(*)::int as count from public.calibrations where voided_at is not null');
        assert.equal(voids.rows[0].count,1);
      } finally { await restored.close(); }
    });
  } finally { await db.close(); }
});
