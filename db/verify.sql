-- Proves RLS isolation as the non-bypass "authenticated" and "anon" roles. Run it as postgres
-- (psql or the SQL editor) after schema.sql. It raises on the first failure, prints
-- "RLS isolation verified" on success, and rolls everything back either way.

begin;

do $$
declare
  bucket_public boolean;
  bucket_file_size_limit bigint;
  bucket_allowed_mime_types text[];
begin
  select public, file_size_limit, allowed_mime_types
  into bucket_public, bucket_file_size_limit, bucket_allowed_mime_types
  from storage.buckets
  where id = 'documents';

  if bucket_public is distinct from false then
    raise exception 'documents bucket must be private';
  end if;
  if bucket_file_size_limit is distinct from 10485760 then
    raise exception 'documents bucket must limit files to 10 MiB';
  end if;
  if bucket_allowed_mime_types is distinct from array['application/pdf']::text[] then
    raise exception 'documents bucket must allow PDF files only';
  end if;
end
$$;

insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-4000-8000-00000000000a', 'owner-a@verify.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000b', 'owner-b@verify.invalid', 'authenticated', 'authenticated');

set local role authenticated;

-- Owner A creates multiple dwellings, one row in every other table, plus a stored object.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

insert into public.spaces (id, kind, name)
values
  ('10000000-0000-4000-8000-000000000001', 'dwelling', 'Home of A'),
  ('10000000-0000-4000-8000-000000000002', 'dwelling', 'Parking of A');

insert into public.documents (id, title, storage_path, mime_type, space_id)
values ('20000000-0000-4000-8000-000000000001', 'Nota simple',
        '00000000-0000-4000-8000-00000000000a/nota-simple.pdf', 'application/pdf',
        '10000000-0000-4000-8000-000000000001');

insert into public.floor_plans (id, space_id, source_document_id, source_kind, title)
values ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        '20000000-0000-4000-8000-000000000001', 'land_registry_note', 'Ground floor');

insert into public.elements (id, space_id, floor_plan_id, kind, name, position_x, position_y, attributes)
values ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        '30000000-0000-4000-8000-000000000001', 'light_point', 'Kitchen ceiling', 0.25, 0.5,
        '{"bulbType":"led","wattage":9}');

insert into public.contracts (id, space_id, kind, provider, starts_on)
values ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        'electricity', 'Provider A', '2026-01-01');

insert into public.expenses (id, space_id, contract_id, kind, description, amount, period_start, period_end)
values ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        '50000000-0000-4000-8000-000000000001', 'utility', 'January electricity', 42.10,
        '2026-01-01', '2026-01-31');

insert into public.expense_groups (id, dwelling_id, name)
values ('70000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000001', 'Electricity');

insert into public.invoices (id, expense_group_id, filename)
values ('80000000-0000-4000-8000-000000000001',
        '70000000-0000-4000-8000-000000000001', 'electricity.pdf');

insert into public.expense_groups (id, dwelling_id, name)
values ('70000000-0000-4000-8000-000000000002',
        '10000000-0000-4000-8000-000000000001', 'Empty expense');
update public.expense_groups set name = 'Renamed electricity'
where id = '70000000-0000-4000-8000-000000000001';

delete from public.expense_groups
where id = '70000000-0000-4000-8000-000000000002';

do $$
begin
  if not exists (select 1 from public.expense_groups where name = 'Renamed electricity')
     or exists (select 1 from public.expense_groups where name = 'Empty expense') then
    raise exception 'owner A cannot rename or delete an empty expense';
  end if;
  begin
    delete from public.expense_groups where name = 'Renamed electricity';
    raise exception 'owner A deleted an expense with invoices';
  exception when foreign_key_violation then null;
  end;
end
$$;

update public.invoices set issued_on = '2026-01-31', amount_cents = 4210
where id = '80000000-0000-4000-8000-000000000001';

do $$
begin
  if not exists (select 1 from public.invoices where amount_cents = 4210) then
    raise exception 'owner A cannot complete the invoice details';
  end if;
  begin
    delete from public.spaces where id = '10000000-0000-4000-8000-000000000001';
    raise exception 'owner A deleted a dwelling with invoices';
  exception when foreign_key_violation then null;
  end;
end
$$;

insert into storage.objects (bucket_id, name)
values
  ('documents', '00000000-0000-4000-8000-00000000000a/nota-simple.pdf'),
  ('documents', '00000000-0000-4000-8000-00000000000a/invoices/80000000-0000-4000-8000-000000000001.pdf');

do $$
begin
  if (select count(*) from public.spaces where kind = 'dwelling') <> 2
     or (select count(*) from public.spaces where kind = 'floor') <> 2 then
    raise exception 'owner A cannot create and read back multiple dwellings';
  end if;
end
$$;

-- Owner A uses the main floor without duplicating it, then checks the room hierarchy.
do $$
declare
  dwelling_id constant uuid := '10000000-0000-4000-8000-000000000001';
  floor_id uuid;
  room_id uuid;
  added_floor uuid;
  added_room uuid;
  linked_table text;
begin
  select id into strict floor_id from public.spaces where parent_id = dwelling_id and kind = 'floor';
  if public.ensure_main_floor(dwelling_id) <> floor_id then
    raise exception 'main floor was not reused';
  end if;

  insert into public.spaces (kind, parent_id, name)
  values ('room', floor_id, 'Kitchen') returning id into room_id;
  update public.spaces set name = 'Dining room' where id = room_id;
  if not found then raise exception 'owner cannot rename own room'; end if;

  begin
    insert into public.spaces (kind, parent_id, name) values ('room', dwelling_id, 'Invalid room');
    raise exception 'a room was attached directly to a dwelling';
  exception when check_violation then null;
  end;
  begin
    update public.spaces set parent_id = room_id where id = floor_id;
    raise exception 'a floor was moved below a room';
  exception when check_violation then null;
  end;

  begin
    delete from public.spaces where id = floor_id;
    raise exception 'last floor was deleted';
  exception when sqlstate 'PT409' then null;
  end;
  insert into public.spaces (kind, parent_id, name) values ('floor', dwelling_id, 'Second floor')
    returning id into added_floor;
  if (select count(*) from public.list_dwelling_floors(dwelling_id)) <> 2 then
    raise exception 'multiple floors were not returned';
  end if;
  begin
    perform public.ensure_main_floor(dwelling_id);
    raise exception 'a main floor was guessed';
  exception when sqlstate 'PT409' then null;
  end;
  insert into public.spaces (kind, parent_id, name) values ('room', added_floor, 'Office')
    returning id into added_room;
  begin
    perform public.delete_dwelling_floor(dwelling_id, added_floor, 'Second floor', '{}'::uuid[]);
    raise exception 'unconfirmed room was deleted';
  exception when sqlstate 'PT409' then null;
  end;
  foreach linked_table in array array['documents', 'contracts', 'expenses', 'elements', 'floor_plans'] loop
    execute format('update public.%I set space_id = $1 where space_id = $2', linked_table)
      using added_room, dwelling_id;
    begin
      perform public.delete_dwelling_floor(dwelling_id, added_floor, 'Second floor', array[added_room]);
      raise exception 'linked data was deleted from %', linked_table;
    exception when sqlstate 'PT422' then null;
    end;
    execute format('update public.%I set space_id = $1 where space_id = $2', linked_table)
      using dwelling_id, added_room;
  end loop;
  perform public.delete_dwelling_floor(dwelling_id, added_floor, 'Second floor', array[added_room]);
  if exists (select 1 from public.spaces where id in (added_floor, added_room))
      or not exists (select 1 from public.spaces where id = room_id) then
    raise exception 'floor deletion did not preserve unrelated rooms';
  end if;
end
$$;

-- Owner B must not see, change or reference anything of A's.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$
declare
  owned_table text;
  visible_rows bigint;
  affected_rows bigint;
begin
  foreach owned_table in array array['spaces', 'documents', 'floor_plans', 'elements', 'contracts', 'expenses'] loop
    execute format('select count(*) from public.%I', owned_table) into visible_rows;
    if visible_rows <> 0 then
      raise exception 'owner B sees % row(s) of A in %', visible_rows, owned_table;
    end if;
    execute format('update public.%I set created_at = now()', owned_table);
    get diagnostics affected_rows = row_count;
    if affected_rows <> 0 then
      raise exception 'owner B updated % row(s) of A in %', affected_rows, owned_table;
    end if;
    execute format('delete from public.%I', owned_table);
    get diagnostics affected_rows = row_count;
    if affected_rows <> 0 then
      raise exception 'owner B deleted % row(s) of A in %', affected_rows, owned_table;
    end if;
  end loop;

  begin
    perform public.ensure_main_floor('10000000-0000-4000-8000-000000000001');
    raise exception 'owner B resolved the floor of owner A';
  exception when sqlstate 'PT404' then null;
  end;

  if exists (select 1 from public.expense_groups)
     or exists (select 1 from public.invoices) then
    raise exception 'owner B sees Economy data of owner A';
  end if;

  begin
    insert into public.expense_groups (dwelling_id, name)
    values ('10000000-0000-4000-8000-000000000001', 'Forged expense');
    raise exception 'owner B attached an expense to a dwelling of A';
  exception when foreign_key_violation then null;
  end;

  begin
    insert into public.invoices (expense_group_id, filename)
    values ('70000000-0000-4000-8000-000000000001', 'forged.pdf');
    raise exception 'owner B attached an invoice to an expense of A';
  exception when foreign_key_violation then null;
  end;

  if exists (select 1 from storage.objects where bucket_id = 'documents') then
    raise exception 'owner B sees an object of A in the documents bucket';
  end if;

  begin
    insert into public.spaces (user_id, kind, name)
    values ('00000000-0000-4000-8000-00000000000a', 'dwelling', 'Forged for A');
    raise exception 'owner B inserted a row owned by A';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.spaces (parent_id, kind, name)
    values ('10000000-0000-4000-8000-000000000001', 'floor', 'Floor under A''s dwelling');
    raise exception 'owner B attached a space to a dwelling of A';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into storage.objects (bucket_id, name)
    values ('documents', '00000000-0000-4000-8000-00000000000a/forged.pdf');
    raise exception 'owner B stored an object under the folder of A';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

-- Anonymous visitors reach no table at all.
set local role anon;

do $$
begin
  begin
    perform 1 from public.spaces;
    raise exception 'anon can read public.spaces';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

reset role;

-- The pilot keeps its control tables private and its data-plane role subject to RLS.
do $$
begin
  if exists (select 1 from pg_roles where rolname in ('hestia_navi', 'hestia_navi_reader') and (rolsuper or rolbypassrls))
      or has_schema_privilege('anon', 'navi_pilot', 'USAGE')
      or has_any_column_privilege('authenticated', 'navi_pilot.scope', 'SELECT')
      or has_table_privilege('authenticated', 'navi_pilot.daily_quota', 'SELECT')
      or has_function_privilege('anon', 'public.navi_demo_expenses()', 'EXECUTE')
      or has_any_column_privilege('hestia_navi_reader', 'public.expenses', 'UPDATE')
      or has_table_privilege('hestia_navi_reader', 'public.expenses', 'DELETE')
      or has_table_privilege('hestia_navi', 'public.spaces', 'SELECT') then
    raise exception 'Navi database privileges are too broad';
  end if;
  if (select count(*) from pg_class where relnamespace = 'navi_pilot'::regnamespace
      and relname in ('scope', 'daily_quota') and relrowsecurity and relforcerowsecurity) <> 2 then
    raise exception 'Navi tables require forced RLS';
  end if;
end
$$;

do $$
begin
  if has_schema_privilege('anon', 'navi_economy', 'USAGE')
      or has_any_column_privilege('authenticated', 'navi_economy.scope', 'SELECT')
      or has_column_privilege('authenticated', 'public.invoices', 'email_source', 'INSERT')
      or has_column_privilege('authenticated', 'public.invoices', 'navi_economy_scope_id', 'INSERT')
      or has_schema_privilege('hestia_navi_economy', 'navi_pilot', 'USAGE')
      or has_table_privilege('hestia_navi_economy', 'public.expenses', 'INSERT')
      or exists (select 1 from pg_roles where rolname = 'hestia_navi_economy' and (rolsuper or rolbypassrls))
      or (select count(*) from pg_class where relnamespace = 'navi_economy'::regnamespace
          and relkind = 'r' and relrowsecurity and relforcerowsecurity) <> 4 then
    raise exception 'Navi Economy database privileges are too broad';
  end if;
end
$$;

select 'RLS isolation verified' as result;

rollback;
