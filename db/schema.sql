-- Canonical schema for fresh databases; deployed changes also need a non-destructive migration.
-- Every table is owned by one user (user_id) and isolated by RLS. Composite foreign keys
-- (child_id, user_id) make a row unable to point at another user's row, because foreign-key
-- checks bypass RLS.

begin;

-- Spaces: a recursive tree (dwelling > floor > room).
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid,
  kind text not null check (kind in ('dwelling', 'floor', 'room')),
  name text not null check (length(trim(name)) > 0),
  cadastral_reference text,
  area_square_meters numeric(10, 2) check (area_square_meters > 0),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (parent_id, user_id) references public.spaces (id, user_id) on delete cascade,
  check (parent_id is null or parent_id <> id),
  check ((kind = 'dwelling') = (parent_id is null))
);
create index spaces_user_id_idx on public.spaces (user_id);
create index spaces_parent_id_idx on public.spaces (parent_id);

-- Documents: files kept in the private "documents" storage bucket, attached to exactly one owner row.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  storage_path text not null unique,
  mime_type text not null,
  space_id uuid,
  element_id uuid,
  contract_id uuid,
  expense_id uuid,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (num_nonnulls(space_id, element_id, contract_id, expense_id) = 1),
  check (split_part(storage_path, '/', 1) = user_id::text)
);
create index documents_user_id_idx on public.documents (user_id);

-- Floor plans: the source document of a space, on which rooms and elements are positioned.
create table public.floor_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  space_id uuid not null,
  source_document_id uuid not null,
  source_kind text not null check (source_kind in ('land_registry_note', 'cadastral_record', 'other')),
  title text not null check (length(trim(title)) > 0),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (space_id, user_id) references public.spaces (id, user_id) on delete cascade,
  foreign key (source_document_id, user_id) references public.documents (id, user_id) on delete restrict
);
create index floor_plans_space_id_idx on public.floor_plans (space_id);

-- Elements: typed physical items of a space; type-specific data lives in attributes.
create table public.elements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  space_id uuid not null,
  floor_plan_id uuid,
  kind text not null check (kind in ('light_point', 'water_point', 'shutoff_valve', 'appliance', 'other')),
  name text not null check (length(trim(name)) > 0),
  position_x numeric(6, 5) check (position_x between 0 and 1),
  position_y numeric(6, 5) check (position_y between 0 and 1),
  attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (space_id, user_id) references public.spaces (id, user_id) on delete cascade,
  foreign key (floor_plan_id, user_id) references public.floor_plans (id, user_id) on delete set null (floor_plan_id),
  check ((position_x is null) = (position_y is null)),
  check (position_x is null or floor_plan_id is not null)
);
create index elements_space_id_idx on public.elements (space_id);

-- Contracts: utility and insurance contracts of a space.
create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  space_id uuid not null,
  kind text not null check (kind in ('insurance', 'electricity', 'gas', 'internet', 'water', 'other')),
  provider text not null check (length(trim(provider)) > 0),
  reference text,
  starts_on date not null,
  ends_on date,
  renews_on date,
  is_auto_renewal boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (space_id, user_id) references public.spaces (id, user_id) on delete cascade,
  check (ends_on is null or ends_on >= starts_on)
);
create index contracts_space_id_idx on public.contracts (space_id);

-- Expenses: what a space costs for a period; may belong to a contract.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  space_id uuid not null,
  contract_id uuid,
  kind text not null check (kind in ('tax', 'fee', 'utility', 'insurance_premium', 'other')),
  description text not null check (length(trim(description)) > 0),
  amount numeric(12, 2) not null check (amount >= 0),
  currency char(3) not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  period_start date not null,
  period_end date not null,
  paid_on date,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (space_id, user_id) references public.spaces (id, user_id) on delete cascade,
  foreign key (contract_id, user_id) references public.contracts (id, user_id) on delete set null (contract_id),
  check (period_end >= period_start)
);
create index expenses_space_id_idx on public.expenses (space_id);
create index expenses_contract_id_idx on public.expenses (contract_id);

create unique index spaces_id_owner_kind_idx on public.spaces (id, user_id, kind);

create table public.expense_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dwelling_id uuid not null,
  dwelling_kind text generated always as ('dwelling'::text) stored,
  name text not null check (length(btrim(name)) between 1 and 120),
  unique (id, user_id),
  foreign key (dwelling_id, user_id, dwelling_kind)
    references public.spaces (id, user_id, kind) on delete cascade
);
create index expense_groups_dwelling_idx on public.expense_groups (dwelling_id, user_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  expense_group_id uuid not null,
  filename text not null check (length(btrim(filename)) between 1 and 255),
  provider text check (length(btrim(provider)) between 1 and 120),
  issued_on date,
  period_start date,
  period_end date,
  amount_cents bigint check (amount_cents between 0 and 99999999999),
  created_at timestamptz not null default now(),
  foreign key (expense_group_id, user_id)
    references public.expense_groups (id, user_id) on delete no action,
  check (period_end >= period_start)
);
create index invoices_group_idx on public.invoices (expense_group_id, user_id);

do $$
declare
  owned_table text;
begin
  foreach owned_table in array array['expense_groups', 'invoices'] loop
    execute format('alter table public.%I enable row level security', owned_table);
    execute format('alter table public.%I force row level security', owned_table);
    execute format('revoke all on public.%I from public, anon, authenticated', owned_table);
    execute format('grant select, insert on public.%I to authenticated', owned_table);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      owned_table || '_owner_only', owned_table
    );
  end loop;
end
$$;

grant update (name), delete on public.expense_groups to authenticated;

grant update (provider, issued_on, period_start, period_end, amount_cents)
  on public.invoices to authenticated;

-- Document attachments, declared once every target table exists.
alter table public.documents
  add foreign key (space_id, user_id) references public.spaces (id, user_id) on delete cascade,
  add foreign key (element_id, user_id) references public.elements (id, user_id) on delete cascade,
  add foreign key (contract_id, user_id) references public.contracts (id, user_id) on delete cascade,
  add foreign key (expense_id, user_id) references public.expenses (id, user_id) on delete cascade;

-- Row Level Security: each user sees and writes only their own rows.
do $$
declare
  owned_table text;
begin
  foreach owned_table in array array['spaces', 'documents', 'floor_plans', 'elements', 'contracts', 'expenses'] loop
    execute format('alter table public.%I enable row level security', owned_table);
    execute format('alter table public.%I force row level security', owned_table);
    execute format('revoke all on public.%I from anon, authenticated', owned_table);
    execute format('grant select, insert, update, delete on public.%I to authenticated', owned_table);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      owned_table || '_owner_only', owned_table
    );
  end loop;
end
$$;

-- Enforce the type of every new or changed edge without rewriting existing spaces.
create function public.check_space_parent() returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
  parent_kind text;
begin
  if tg_op = 'UPDATE' then
    if new.kind is distinct from old.kind then
      raise exception using errcode = '23514', message = 'Space kind cannot change';
    end if;
    if new.parent_id is not distinct from old.parent_id
       and new.user_id is not distinct from old.user_id then
      return new;
    end if;
  end if;

  if new.kind in ('floor', 'room') then
    select kind into parent_kind
    from public.spaces
    where id = new.parent_id and user_id = new.user_id
    for key share;
    if not found then
      raise exception using errcode = '23503', message = 'Space parent unavailable';
    end if;
    if parent_kind is distinct from (case new.kind when 'floor' then 'dwelling' else 'floor' end) then
      raise exception using errcode = '23514', message = 'Invalid parent for space';
    end if;
  end if;
  return new;
end
$$;

create trigger check_space_parent
before insert or update of kind, parent_id, user_id on public.spaces
for each row execute function public.check_space_parent();

create function public.create_dwelling_floor() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.spaces (parent_id, user_id, kind, name)
  values (new.id, new.user_id, 'floor', 'Main floor');
  return new;
end
$$;

create trigger create_dwelling_floor
after insert on public.spaces
for each row when (new.kind = 'dwelling')
execute function public.create_dwelling_floor();

-- Serialize initialization on the dwelling and preserve any existing single floor.
create function public.ensure_main_floor(dwelling_id uuid) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  floor_ids uuid[];
  floor_id uuid;
begin
  perform 1 from public.spaces
  where id = dwelling_id and kind = 'dwelling' and parent_id is null
  for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Dwelling unavailable';
  end if;

  if exists (select 1 from public.spaces where parent_id = dwelling_id and kind <> 'floor') then
    raise exception using errcode = 'PT422', message = 'Dwelling has spaces outside its floors';
  end if;

  select array(select id from public.spaces
               where parent_id = dwelling_id and kind = 'floor' limit 2)
  into floor_ids;
  case cardinality(floor_ids)
    when 0 then
      insert into public.spaces (parent_id, kind, name)
      values (dwelling_id, 'floor', 'Main floor') returning id into floor_id;
    when 1 then
      floor_id := floor_ids[1];
    else
      raise exception using errcode = 'PT409', message = 'Main floor is ambiguous';
  end case;
  return floor_id;
end
$$;

revoke all on function public.check_space_parent() from public, anon;
revoke all on function public.create_dwelling_floor() from public, anon;
revoke all on function public.ensure_main_floor(uuid) from public, anon;
grant execute on function public.ensure_main_floor(uuid) to authenticated;

-- Return all floors without choosing a main floor for a multi-floor dwelling.
create function public.list_dwelling_floors(dwelling_id uuid)
returns table (id uuid, name text)
language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.spaces s where s.id = dwelling_id and s.kind = 'dwelling' for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Dwelling unavailable';
  end if;
  if exists (select 1 from public.spaces s where s.parent_id = dwelling_id and s.kind <> 'floor') then
    raise exception using errcode = 'PT422', message = 'Dwelling has spaces outside its floors';
  end if;
  if not exists (select 1 from public.spaces s where s.parent_id = dwelling_id) then
    perform public.ensure_main_floor(dwelling_id);
  end if;
  return query select s.id, s.name from public.spaces s
    where s.parent_id = dwelling_id and s.kind = 'floor' order by s.created_at, s.id;
end
$$;

create function public.floor_has_linked_data(space_ids uuid[]) returns boolean
language sql security invoker set search_path = ''
as $$
  select exists (select 1 from public.documents where space_id = any(space_ids))
      or exists (select 1 from public.contracts where space_id = any(space_ids))
      or exists (select 1 from public.expenses where space_id = any(space_ids))
      or exists (select 1 from public.elements where space_id = any(space_ids))
      or exists (select 1 from public.floor_plans where space_id = any(space_ids))
$$;

-- Preserve dwelling deletion semantics; guard standalone floor deletes and moves.
create function public.guard_dwelling_floor() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.parent_id is distinct from old.parent_id then
      raise exception using errcode = '23514', message = 'Floor cannot change dwelling';
    end if;
    return new;
  end if;

  perform 1 from public.spaces where id = old.parent_id and kind = 'dwelling' for update;
  if not found then
    return old;
  end if;
  if not exists (
    select 1 from public.spaces where parent_id = old.parent_id and kind = 'floor' and id <> old.id
  ) then
    raise exception using errcode = 'PT409', message = 'Cannot delete the last floor';
  end if;
  if exists (select 1 from public.spaces where parent_id = old.id)
     or public.floor_has_linked_data(array[old.id]) then
    raise exception using errcode = 'PT422', message = 'Floor has dependent data';
  end if;
  return old;
end
$$;

create trigger guard_dwelling_floor
before delete or update of parent_id on public.spaces
for each row when (old.kind = 'floor') execute function public.guard_dwelling_floor();

create function public.delete_dwelling_floor(
  dwelling_id uuid, floor_id uuid, confirmed_name text, confirmed_rooms uuid[]
) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  floor_name text;
  room_ids uuid[];
begin
  perform 1 from public.spaces where id = dwelling_id and kind = 'dwelling' for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Dwelling unavailable';
  end if;
  select name into floor_name from public.spaces
  where id = floor_id and parent_id = dwelling_id and kind = 'floor' for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Floor unavailable';
  end if;
  if not exists (
    select 1 from public.spaces where parent_id = dwelling_id and kind = 'floor' and id <> floor_id
  ) then
    raise exception using errcode = 'PT409', message = 'Cannot delete the last floor';
  end if;

  -- These locks also block new references through the foreign keys.
  perform 1 from public.spaces where parent_id = floor_id order by id for update;
  select array(select id from public.spaces where parent_id = floor_id and kind = 'room' order by id)
  into room_ids;
  if floor_name is distinct from confirmed_name or room_ids is distinct from
    array(select unnest(confirmed_rooms) order by 1) then
    raise exception using errcode = 'PT409', message = 'Floor changed since confirmation';
  end if;
  if exists (select 1 from public.spaces where parent_id = floor_id and kind <> 'room')
     or exists (select 1 from public.spaces where parent_id = any(room_ids))
     or public.floor_has_linked_data(array_prepend(floor_id, room_ids)) then
    raise exception using errcode = 'PT422', message = 'Floor or rooms have dependent data';
  end if;

  delete from public.spaces where id = any(room_ids);
  delete from public.spaces where id = floor_id;
end
$$;

revoke all on function public.list_dwelling_floors(uuid) from public, anon;
revoke all on function public.delete_dwelling_floor(uuid, uuid, text, uuid[]) from public, anon;
revoke all on function public.floor_has_linked_data(uuid[]) from public, anon;
revoke all on function public.guard_dwelling_floor() from public, anon;
grant execute on function public.list_dwelling_floors(uuid) to authenticated;
grant execute on function public.delete_dwelling_floor(uuid, uuid, text, uuid[]) to authenticated;
grant execute on function public.floor_has_linked_data(uuid[]) to authenticated;

-- Storage: private bucket; objects live under "{user_id}/..." and only their owner reaches them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy documents_bucket_owner_only on storage.objects for all to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Navi's database login starts disabled. Its password is provisioned outside SQL files.
create role hestia_navi nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema navi_pilot;
revoke all on schema navi_pilot from public;
grant usage on schema navi_pilot, public to hestia_navi;

create table navi_pilot.scope (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null,
  space_id uuid not null,
  enabled boolean not null default false,
  foreign key (space_id, user_id) references public.spaces (id, user_id) on delete cascade
);
alter table navi_pilot.scope enable row level security;
alter table navi_pilot.scope force row level security;
grant select (user_id, space_id, enabled) on navi_pilot.scope to hestia_navi;
create policy navi_scope_enabled on navi_pilot.scope for select to hestia_navi using (enabled);

create table navi_pilot.daily_quota (
  day date primary key,
  operations integer not null check (operations between 1 and 100)
);
alter table navi_pilot.daily_quota enable row level security;
alter table navi_pilot.daily_quota force row level security;
grant select, insert, update (operations) on navi_pilot.daily_quota to hestia_navi;
create policy navi_quota_enabled on navi_pilot.daily_quota for all to hestia_navi
  using (exists (select 1 from navi_pilot.scope))
  with check (exists (select 1 from navi_pilot.scope));

grant select (id, user_id, space_id, contract_id, kind, description, amount, currency,
              period_start, period_end, paid_on),
      insert (user_id, space_id, kind, description, amount, currency, period_start, period_end, paid_on),
      update (kind, description, amount, currency, period_start, period_end, paid_on),
      delete on public.expenses to hestia_navi;

create policy expenses_navi_demo on public.expenses for all to hestia_navi
  using (
    contract_id is null and currency in ('EUR', 'USD', 'GBP') and
    (user_id, space_id) in (select scope.user_id, scope.space_id from navi_pilot.scope)
  )
  with check (
    contract_id is null and currency in ('EUR', 'USD', 'GBP') and
    (user_id, space_id) in (select scope.user_id, scope.space_id from navi_pilot.scope)
  );

-- Read-only projection for one approved Google sign-in. The role cannot log in or bypass RLS.
create role hestia_navi_reader nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
alter table navi_pilot.scope
  add column reader_user_id uuid references auth.users (id) on delete set null,
  add check (reader_user_id is distinct from user_id);

grant usage on schema navi_pilot to authenticated, hestia_navi_reader;
grant usage on schema public to hestia_navi_reader;
grant select (user_id, space_id, enabled, reader_user_id) on navi_pilot.scope to hestia_navi_reader;
create policy navi_scope_reader on navi_pilot.scope for select to hestia_navi_reader
  using (enabled and reader_user_id = (select auth.uid()));

grant select (id, user_id, space_id, contract_id, kind, description, amount, currency,
              period_start, period_end)
  on public.expenses to hestia_navi_reader;
create policy expenses_navi_reader on public.expenses for select to hestia_navi_reader
  using (
    contract_id is null and currency in ('EUR', 'USD', 'GBP') and
    (user_id, space_id) in (select scope.user_id, scope.space_id from navi_pilot.scope)
  );

create function navi_pilot.read_expenses()
returns table (id uuid, kind text, description text, amount text, currency text, period_start date, period_end date)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from navi_pilot.scope where reader_user_id = (select auth.uid())) then
    raise exception using errcode = 'PT403', message = 'Demo unavailable';
  end if;

  return query
    select expense.id, expense.kind, left(expense.description, 240), expense.amount::text,
           expense.currency::text, expense.period_start, expense.period_end
    from public.expenses as expense
    order by expense.period_start desc, expense.id
    limit 20;
end
$$;

-- Transfer function ownership so even its definer is constrained by the read-only RLS policy.
grant hestia_navi_reader to current_user with set true;
grant create on schema navi_pilot to hestia_navi_reader;
alter function navi_pilot.read_expenses() owner to hestia_navi_reader;
revoke create on schema navi_pilot from hestia_navi_reader;
revoke execute on function navi_pilot.read_expenses() from public, anon, authenticated;
grant execute on function navi_pilot.read_expenses() to authenticated;

create function public.navi_demo_expenses()
returns table (id uuid, kind text, description text, amount text, currency text, period_start date, period_end date)
language sql stable security invoker set search_path = ''
as $$
  select * from navi_pilot.read_expenses()
$$;

revoke execute on function public.navi_demo_expenses() from public, anon, authenticated;
grant execute on function public.navi_demo_expenses() to authenticated;

alter table navi_pilot.scope
  add column verification_id uuid,
  add column verification_until timestamptz,
  add column verification_ready boolean not null default false,
  add check ((verification_id is null) = (verification_until is null)),
  add check (not verification_ready or (not enabled and verification_id is not null));

alter policy navi_scope_enabled on navi_pilot.scope
  using (enabled or (verification_ready and verification_until > statement_timestamp()));

alter policy navi_scope_reader on navi_pilot.scope
  using (
    (enabled or (verification_ready and verification_until > statement_timestamp()))
    and reader_user_id = (select auth.uid())
  );

-- PostgREST sets these claims after JWT validation. The reader role needs no Auth schema access.
alter policy navi_scope_reader on navi_pilot.scope
  using (
    (enabled or (verification_ready and verification_until > statement_timestamp()))
    and exists (
      select 1
      from (select nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb as claims) jwt
      where jwt.claims->>'role' = 'authenticated'
        and jwt.claims->>'sub' = reader_user_id::text
    )
  );

-- Preserve the restricted function owner and existing EXECUTE grants.
create or replace function navi_pilot.read_expenses()
returns table (id uuid, kind text, description text, amount text, currency text, period_start date, period_end date)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from navi_pilot.scope) then
    raise exception using errcode = 'PT403', message = 'Demo unavailable';
  end if;

  return query
    select expense.id, expense.kind, left(expense.description, 240), expense.amount::text,
           expense.currency::text, expense.period_start, expense.period_end
    from public.expenses as expense
    order by expense.period_start desc, expense.id
    limit 20;
end
$$;

commit;
