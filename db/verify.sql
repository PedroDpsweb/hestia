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

insert into storage.objects (bucket_id, name)
values ('documents', '00000000-0000-4000-8000-00000000000a/nota-simple.pdf');

do $$
begin
  if (select count(*) from public.spaces where kind = 'dwelling') <> 2 then
    raise exception 'owner A cannot create and read back multiple dwellings';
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

select 'RLS isolation verified' as result;

rollback;
