-- Run as the Supabase migration owner.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.laboratories (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(trim(name)) > 0),
  timezone text not null default 'UTC'
);
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  laboratory_id uuid not null references public.laboratories(id),
  name text not null check (length(trim(name)) > 0),
  contact_email text,
  unique (laboratory_id, id)
);
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  laboratory_id uuid not null references public.laboratories(id),
  user_id uuid not null unique references auth.users(id),
  role text not null check (role in ('owner','staff','client')),
  client_id uuid,
  check ((role = 'client' and client_id is not null) or (role <> 'client' and client_id is null)),
  foreign key (laboratory_id, client_id) references public.clients(laboratory_id, id)
);
create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  laboratory_id uuid not null references public.laboratories(id),
  client_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  manufacturer text,
  model text,
  serial_number text not null check (length(trim(serial_number)) > 0),
  archived_at timestamptz,
  unique (laboratory_id, id),
  foreign key (laboratory_id, client_id) references public.clients(laboratory_id, id)
);
create unique index equipment_serial_unique on public.equipment(laboratory_id, client_id, serial_number);
create table public.calibrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  laboratory_id uuid not null references public.laboratories(id),
  equipment_id uuid not null,
  client_id uuid not null,
  calibrated_on date not null,
  next_due_on date,
  certificate_number text,
  notes text,
  file_path text unique,
  created_by uuid not null references auth.users(id),
  voided_at timestamptz,
  void_reason text,
  check (next_due_on is null or next_due_on >= calibrated_on),
  check ((voided_at is null and void_reason is null) or (voided_at is not null and length(trim(void_reason)) > 0)),
  foreign key (laboratory_id, equipment_id) references public.equipment(laboratory_id, id),
  foreign key (laboratory_id, client_id) references public.clients(laboratory_id, id)
);
create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  laboratory_id uuid not null references public.laboratories(id),
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid not null
);
create index memberships_lab_idx on public.memberships(laboratory_id);
create index equipment_client_idx on public.equipment(laboratory_id, client_id);
create index calibrations_latest_idx on public.calibrations(laboratory_id, equipment_id, calibrated_on desc, created_at desc, id desc) where voided_at is null;
create index calibrations_client_idx on public.calibrations(laboratory_id, client_id);
create index audit_lab_idx on public.audit_events(laboratory_id, created_at desc);

-- These helpers run as their owner to avoid recursive membership policies.
create function private.lab_role(lab uuid) returns text language sql stable security definer set search_path = '' as $$
  select m.role from public.memberships m where m.laboratory_id = lab and m.user_id = auth.uid()
$$;
create function private.client_for(lab uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select m.client_id from public.memberships m where m.laboratory_id = lab and m.user_id = auth.uid() and m.role = 'client'
$$;
revoke all on function private.lab_role(uuid), private.client_for(uuid) from public;
grant execute on function private.lab_role(uuid), private.client_for(uuid) to authenticated;

create function private.validate_timezone() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Invalid laboratory timezone';
  end if;
  return new;
end $$;
create trigger laboratory_timezone before insert or update of timezone on public.laboratories for each row execute function private.validate_timezone();

create function private.touch_equipment() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger equipment_touch before update on public.equipment for each row execute function private.touch_equipment();

create function private.guard_calibration() returns trigger language plpgsql security definer set search_path = '' as $$
declare e public.equipment; tz text;
begin
  if tg_op = 'DELETE' then raise exception 'Calibrations cannot be deleted'; end if;
  if tg_op = 'UPDATE' then
    if old.voided_at is not null or new.voided_at is null or
       coalesce(length(trim(new.void_reason)),0) = 0 or
       (to_jsonb(new) - 'voided_at' - 'void_reason') is distinct from (to_jsonb(old) - 'voided_at' - 'void_reason') then
      raise exception 'Calibrations can only be voided once with a reason';
    end if;
    return new;
  end if;
  select * into e from public.equipment where id = new.equipment_id and laboratory_id = new.laboratory_id for update;
  if not found or e.archived_at is not null then raise exception 'Equipment unavailable'; end if;
  new.client_id := e.client_id;
  select timezone into tz from public.laboratories where id = new.laboratory_id;
  if new.calibrated_on > (now() at time zone tz)::date then raise exception 'Calibration date is in the future'; end if;
  if new.voided_at is not null or new.void_reason is not null then raise exception 'New calibration cannot be voided'; end if;
  if new.file_path is not null and
     (new.file_path !~ ('^' || new.laboratory_id::text || '/' || new.equipment_id::text || '/[0-9a-f-]{36}\.pdf$')) then
    raise exception 'Invalid certificate path';
  end if;
  return new;
end $$;
create trigger calibration_guard before insert or update or delete on public.calibrations for each row execute function private.guard_calibration();

create function private.audit_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare lab uuid; entity uuid; actor uuid; act text;
begin
  lab := new.laboratory_id; entity := new.id;
  actor := coalesce(nullif(current_setting('app.actor_id', true),'')::uuid, auth.uid());
  act := lower(tg_op);
  if tg_table_name = 'calibrations' and tg_op = 'UPDATE' then act := 'void'; end if;
  insert into public.audit_events(laboratory_id, actor_id, action, entity_type, entity_id)
    values (lab, actor, act, tg_table_name, entity);
  return new;
end $$;
create trigger clients_audit after insert or update on public.clients for each row execute function private.audit_change();
create trigger equipment_audit after insert or update on public.equipment for each row execute function private.audit_change();
create trigger calibrations_audit after insert or update on public.calibrations for each row execute function private.audit_change();

alter table public.laboratories enable row level security;
alter table public.memberships enable row level security;
alter table public.clients enable row level security;
alter table public.equipment enable row level security;
alter table public.calibrations enable row level security;
alter table public.audit_events enable row level security;
revoke all on public.laboratories, public.memberships, public.clients, public.equipment, public.calibrations, public.audit_events from anon, authenticated;
grant select on public.laboratories, public.memberships, public.clients, public.equipment, public.calibrations, public.audit_events to authenticated;
grant insert (laboratory_id, name, contact_email), update (name, contact_email) on public.clients to authenticated;
grant insert (laboratory_id, client_id, name, manufacturer, model, serial_number),
  update (client_id, name, manufacturer, model, serial_number, archived_at) on public.equipment to authenticated;

create policy labs_read on public.laboratories for select to authenticated using (private.lab_role(id) is not null);
create policy memberships_self on public.memberships for select to authenticated using (user_id = auth.uid());
create policy clients_read on public.clients for select to authenticated using (
  private.lab_role(laboratory_id) in ('owner','staff') or id = private.client_for(laboratory_id));
create policy clients_insert on public.clients for insert to authenticated with check (private.lab_role(laboratory_id) in ('owner','staff'));
create policy clients_update on public.clients for update to authenticated using (private.lab_role(laboratory_id) in ('owner','staff'))
  with check (private.lab_role(laboratory_id) in ('owner','staff'));
create policy equipment_read on public.equipment for select to authenticated using (
  private.lab_role(laboratory_id) in ('owner','staff') or (client_id = private.client_for(laboratory_id) and archived_at is null));
create policy equipment_insert on public.equipment for insert to authenticated with check (private.lab_role(laboratory_id) in ('owner','staff'));
create policy equipment_update on public.equipment for update to authenticated using (private.lab_role(laboratory_id) in ('owner','staff'))
  with check (private.lab_role(laboratory_id) in ('owner','staff'));
create policy calibrations_read on public.calibrations for select to authenticated using (
  private.lab_role(laboratory_id) in ('owner','staff') or (client_id = private.client_for(laboratory_id) and voided_at is null));
create policy audit_read on public.audit_events for select to authenticated using (private.lab_role(laboratory_id) in ('owner','staff'));

-- Only the trusted certificate function can create a record after validating the PDF.
create function public.commit_calibration(
  p_actor uuid, p_lab uuid, p_equipment uuid, p_calibrated date, p_due date,
  p_number text, p_notes text, p_path text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if not exists (select 1 from public.memberships where user_id = p_actor and laboratory_id = p_lab and role in ('owner','staff')) then
    raise exception 'Not authorized';
  end if;
  perform set_config('app.actor_id', p_actor::text, true);
  insert into public.calibrations(laboratory_id,equipment_id,client_id,calibrated_on,next_due_on,certificate_number,notes,file_path,created_by)
    values (p_lab,p_equipment,null,p_calibrated,p_due,p_number,p_notes,p_path,p_actor) returning id into result;
  return result;
end $$;
revoke all on function public.commit_calibration(uuid,uuid,uuid,date,date,text,text,text) from public, anon, authenticated;
grant execute on function public.commit_calibration(uuid,uuid,uuid,date,date,text,text,text) to service_role;

create function public.void_calibration(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare lab uuid;
begin
  select laboratory_id into lab from public.calibrations where id = p_id for update;
  if lab is null or coalesce(private.lab_role(lab),'') not in ('owner','staff') then raise exception 'Not authorized'; end if;
  if coalesce(length(trim(p_reason)),0) = 0 then raise exception 'A reason is required'; end if;
  update public.calibrations set voided_at = now(), void_reason = trim(p_reason) where id = p_id;
end $$;
revoke all on function public.void_calibration(uuid,text) from public, anon;
grant execute on function public.void_calibration(uuid,text) to authenticated;

-- No client Storage policies are granted. All uploads and 60-second links go
-- through the authenticated certificate function, which checks record visibility.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('certificates','certificates',false,5242880,array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
