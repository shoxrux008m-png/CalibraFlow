-- Run manually in an isolated test project with psql -v owner_id=YOUR_AUTH_USER_UUID.
-- The owner account must already exist in Supabase Auth.
begin;
insert into public.laboratories(id,name,timezone)
values ('a0000000-0000-4000-8000-000000000001','Precision Calibration Lab','UTC');
insert into public.clients(id,laboratory_id,name,contact_email)
values ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','Northstar Manufacturing','quality@example.com');
insert into public.memberships(laboratory_id,user_id,role)
values ('a0000000-0000-4000-8000-000000000001', :'owner_id'::uuid,'owner');
insert into public.equipment(id,laboratory_id,client_id,name,manufacturer,model,serial_number)
values ('c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',
'b0000000-0000-4000-8000-000000000001','Digital Pressure Gauge','Example Instruments','PG-100','DEMO-001');
select public.commit_calibration(:'owner_id'::uuid,'a0000000-0000-4000-8000-000000000001',
'c0000000-0000-4000-8000-000000000001',current_date - 350,current_date + 15,'DEMO-CERT-001','Synthetic example',null);
commit;
