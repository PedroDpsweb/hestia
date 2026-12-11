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

create role hestia_navi_economy nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema navi_economy;
revoke all on schema navi_economy from public;
grant usage on schema navi_economy, public to hestia_navi_economy;

alter table public.expense_groups add unique (id, user_id, dwelling_id);

create table navi_economy.scope (
  singleton boolean primary key default true check (singleton),
  id uuid not null unique default gen_random_uuid(),
  owner_id uuid not null,
  dwelling_id uuid not null,
  group_id uuid not null,
  enabled boolean not null default false,
  unique (id, owner_id, group_id),
  foreign key (group_id, owner_id, dwelling_id)
    references public.expense_groups (id, user_id, dwelling_id)
);

-- A provisioned target cannot redirect existing grants or imported invoices.
create function navi_economy.keep_target() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (new.id, new.owner_id, new.dwelling_id, new.group_id)
      is distinct from (old.id, old.owner_id, old.dwelling_id, old.group_id) then
    raise exception using errcode = '23514', message = 'Economy pilot target is immutable';
  end if;
  return new;
end
$$;
revoke all on function navi_economy.keep_target() from public, anon, authenticated;
create trigger navi_economy_keep_target
before update of id, owner_id, dwelling_id, group_id on navi_economy.scope
for each row execute function navi_economy.keep_target();

create table navi_economy.requests (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null references navi_economy.scope (id) on delete cascade,
  token_digest text not null unique check (token_digest ~ '^[a-f0-9]{64}$'),
  state text not null default 'pending' check (state in ('pending', 'approved', 'rejected', 'revoked')),
  expires_at timestamptz not null,
  notices integer not null default 0 check (notices between 0 and 2)
);
create table navi_economy.quota (
  day date primary key,
  operations integer not null check (operations between 1 and 100)
);

alter table public.invoices
  alter column filename drop not null,
  add column email_source text check (email_source ~ '^[a-f0-9]{64}$'),
  add column navi_economy_scope_id uuid,
  add unique (navi_economy_scope_id, email_source),
  add foreign key (navi_economy_scope_id, user_id, expense_group_id)
    references navi_economy.scope (id, owner_id, group_id),
  add constraint invoices_email_evidence check (
    (navi_economy_scope_id is null and filename is not null)
    or (navi_economy_scope_id is not null and email_source is not null
      and provider is not null and amount_cents is not null
      and period_start is not null and period_end is not null)
  );

create table navi_economy.originals (
  invoice_id uuid primary key references public.invoices (id) on delete cascade,
  content bytea not null check (octet_length(content) between 6 and 524288
    and substring(content from 1 for 5) = convert_to('%PDF-', 'UTF8'))
);

do $$
declare controlled_table text;
begin
  foreach controlled_table in array array['scope', 'requests', 'quota', 'originals'] loop
    execute format('alter table navi_economy.%I enable row level security', controlled_table);
    execute format('alter table navi_economy.%I force row level security', controlled_table);
  end loop;
end
$$;

grant select, update (enabled) on navi_economy.scope to hestia_navi_economy;
create policy navi_economy_scope on navi_economy.scope to hestia_navi_economy using (true);
grant select, insert, update on navi_economy.requests, navi_economy.quota to hestia_navi_economy;
grant delete on navi_economy.requests to hestia_navi_economy;
create policy navi_economy_requests on navi_economy.requests to hestia_navi_economy using (true);
create policy navi_economy_quota on navi_economy.quota to hestia_navi_economy using (true);

grant select (id, user_id, dwelling_id) on public.expense_groups to hestia_navi_economy;
create policy expense_groups_navi_economy on public.expense_groups for select to hestia_navi_economy
  using (exists (
    select 1 from navi_economy.scope economy
    where economy.group_id = expense_groups.id and economy.dwelling_id = expense_groups.dwelling_id
      and economy.owner_id = expense_groups.user_id
  ));
grant select (id, user_id, expense_group_id, filename, provider, amount_cents, period_start, period_end,
              email_source, navi_economy_scope_id),
  insert (user_id, expense_group_id, provider, amount_cents, period_start, period_end, email_source, navi_economy_scope_id),
  update (filename) on public.invoices to hestia_navi_economy;
create policy invoices_navi_economy on public.invoices to hestia_navi_economy
  using (exists (
    select 1 from navi_economy.scope economy join public.expense_groups expense_group
      on expense_group.id = economy.group_id
    where economy.id = invoices.navi_economy_scope_id
      and economy.group_id = invoices.expense_group_id and economy.owner_id = invoices.user_id
  ));
grant select, insert on navi_economy.originals to hestia_navi_economy;
create policy navi_economy_originals on navi_economy.originals to hestia_navi_economy
  using (exists (select 1 from public.invoices where id = originals.invoice_id and navi_economy_scope_id is not null));

-- Ordinary Economy clients retain their current invoice insert contract.
revoke insert on public.invoices from authenticated;
grant insert (id, user_id, expense_group_id, filename, provider, issued_on, period_start, period_end, amount_cents)
  on public.invoices to authenticated;

create function navi_economy.run(
  operation text, agent_digest text, actor uuid, target_dwelling uuid, target_group uuid, input jsonb
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  settings navi_economy.scope%rowtype;
  access_request navi_economy.requests%rowtype;
  invoice public.invoices%rowtype;
  target_id uuid;
  result jsonb;
  pdf bytea;
begin
  -- Serialize the two-item grant, daily quota and write with switch and revocation.
  select * into settings from navi_economy.scope for update;
  if not found or settings.dwelling_id is distinct from target_dwelling
      or settings.group_id is distinct from target_group then
    return jsonb_build_object('status', 403, 'error', 'unavailable');
  end if;

  if actor is not null then
    if settings.owner_id is distinct from actor then
      return jsonb_build_object('status', 403, 'error', 'unavailable');
    end if;

    if operation = 'switch' then
      update navi_economy.scope set enabled = (input->>'enabled')::boolean;
      if not (input->>'enabled')::boolean then
        update navi_economy.requests set state = 'revoked' where scope_id = settings.id and state in ('pending', 'approved');
      end if;
      return jsonb_build_object('status', 200);
    elsif operation = 'dashboard' then
      return jsonb_build_object('status', 200, 'enabled', settings.enabled,
        'dwelling_id', settings.dwelling_id, 'group_id', settings.group_id, 'requests', (
        select coalesce(jsonb_agg(jsonb_build_object('id', id, 'state', state, 'expires_at', expires_at)
          order by expires_at), '[]'::jsonb)
        from navi_economy.requests
        where scope_id = settings.id and state in ('pending', 'approved') and expires_at > clock_timestamp()
      ), 'items', (
        select coalesce(jsonb_agg(item), '[]'::jsonb) from (
          select id, provider, period_start, period_end, amount_cents, filename
          from public.invoices order by period_start desc, id limit 20
        ) item
      ), 'totals', (
        select coalesce(jsonb_object_agg(month, amount), '{}'::jsonb)
        from (select to_char(period_start, 'YYYY-MM') as month, sum(amount_cents) as amount
          from public.invoices group by 1) months
      ));
    elsif operation = 'download' then
      select i.filename, o.content into invoice.filename, pdf
      from public.invoices i join navi_economy.originals o on i.id = o.invoice_id
      where i.id = (input->>'id')::uuid;
      if not found then return jsonb_build_object('status', 404, 'error', 'not_found'); end if;
      return jsonb_build_object('status', 200, 'filename', invoice.filename, 'pdf', encode(pdf, 'base64'));
    elsif operation in ('approve', 'reject', 'revoke') then
      if operation = 'approve' and (
        not settings.enabled or settings.dwelling_id is distinct from (input->>'dwelling_id')::uuid
        or settings.group_id is distinct from (input->>'group_id')::uuid
      ) then
        return jsonb_build_object('status', 403, 'error', 'unavailable');
      end if;
      update navi_economy.requests
      set state = case operation when 'approve' then 'approved' when 'reject' then 'rejected' else 'revoked' end,
          expires_at = case when operation = 'approve' then clock_timestamp() + interval '15 minutes'
            else expires_at end
      where scope_id = settings.id and id = (input->>'id')::uuid and expires_at > clock_timestamp()
        and state = case when operation = 'revoke' then 'approved' else 'pending' end;
      if not found then return jsonb_build_object('status', 404, 'error', 'not_found'); end if;
      return jsonb_build_object('status', 200);
    end if;
    return jsonb_build_object('status', 400, 'error', 'invalid_operation');
  end if;

  if not settings.enabled or agent_digest is null then
    return jsonb_build_object('status', 403, 'error', 'disabled');
  end if;

  if operation = 'request' then
    -- Only active requests count toward the ten-device cap. Keep recent terminal
    -- digests reserved so an old bearer cannot silently renew itself.
    delete from navi_economy.requests where expires_at < clock_timestamp() - interval '1 day';
    select * into access_request from navi_economy.requests where scope_id = settings.id and token_digest = agent_digest;
    if found then
      if access_request.expires_at <= clock_timestamp() or access_request.state in ('rejected', 'revoked') then
        return jsonb_build_object('status', 403, 'error', 'request_closed');
      end if;
      return jsonb_build_object('status', 200, 'id', access_request.id, 'expires_at', access_request.expires_at);
    end if;
    if (select count(*) from navi_economy.requests
        where scope_id = settings.id and state in ('pending', 'approved') and expires_at > clock_timestamp()) >= 10
      or (select count(*) from navi_economy.requests) >= 100 then
      return jsonb_build_object('status', 429, 'error', 'request_limit');
    end if;
    insert into navi_economy.requests (scope_id, token_digest, expires_at)
    values (settings.id, agent_digest, clock_timestamp() + interval '15 minutes') returning * into access_request;
    return jsonb_build_object('status', 201, 'id', access_request.id, 'expires_at', access_request.expires_at);
  end if;

  select * into access_request from navi_economy.requests
  where scope_id = settings.id and token_digest = agent_digest and state = 'approved'
    and expires_at > clock_timestamp();
  if not found then return jsonb_build_object('status', 403, 'error', 'unapproved'); end if;
  insert into navi_economy.quota as quota (day, operations)
  values ((clock_timestamp() at time zone 'UTC')::date, 1)
  on conflict (day) do update set operations = quota.operations + 1 where quota.operations < 100;
  if not found then return jsonb_build_object('status', 429, 'error', 'daily_quota'); end if;

  if operation = 'notice' then
    select i.id into target_id from public.invoices i
    where i.expense_group_id = settings.group_id and i.email_source = input->>'source';
    if found then
      if not exists (
        select 1 from public.invoices i where i.id = target_id and i.provider = input->>'provider'
          and i.amount_cents = (input->>'amount_cents')::bigint
          and i.period_start = (input->>'period_start')::date and i.period_end = (input->>'period_end')::date
      ) then return jsonb_build_object('status', 409, 'error', 'source_conflict'); end if;
    else
      if access_request.notices >= 2 then return jsonb_build_object('status', 429, 'error', 'notice_limit'); end if;
      insert into public.invoices
        (user_id, expense_group_id, provider, amount_cents, period_start, period_end, email_source, navi_economy_scope_id)
      values (settings.owner_id, settings.group_id, input->>'provider', (input->>'amount_cents')::bigint,
        (input->>'period_start')::date, (input->>'period_end')::date, input->>'source', settings.id)
      returning id into target_id;
      update navi_economy.requests set notices = notices + 1 where id = access_request.id;
      result := jsonb_build_object('status', 201);
    end if;
  elsif operation in ('get', 'attach') then
    target_id := (input->>'id')::uuid;
    select filename into invoice.filename from public.invoices where id = target_id;
    if not found then return jsonb_build_object('status', 404, 'error', 'not_found'); end if;
    if operation = 'attach' then
      pdf := decode(input->>'pdf', 'base64');
      if invoice.filename is not null then
        if invoice.filename is distinct from input->>'filename' or not exists (
          select 1 from navi_economy.originals o where o.invoice_id = target_id and o.content = pdf
        ) then return jsonb_build_object('status', 409, 'error', 'original_conflict'); end if;
      else
        insert into navi_economy.originals values (target_id, pdf);
        update public.invoices set filename = input->>'filename' where id = target_id;
        if not found then raise exception 'Invoice left the approved scope'; end if;
      end if;
    end if;
  else
    return jsonb_build_object('status', 400, 'error', 'invalid_operation');
  end if;

  return coalesce(result, jsonb_build_object('status', 200)) || (
    select jsonb_build_object('id', id, 'provider', provider, 'amount_cents', amount_cents,
      'period_start', period_start, 'period_end', period_end,
      'evidence', case when filename is null then 'email_confirmed' else 'with_pdf' end)
    from public.invoices where id = target_id
  );
end
$$;

revoke all on function navi_economy.run(text, text, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function navi_economy.run(text, text, uuid, uuid, uuid, jsonb) to hestia_navi_economy;


-- Ordinary Economy downloads are still scoped by the caller's existing invoice RLS policy.
grant usage on schema navi_economy to authenticated;
grant select on navi_economy.originals to authenticated;
create policy navi_economy_owned_original on navi_economy.originals for select to authenticated
  using (exists (select 1 from public.invoices where id = originals.invoice_id and navi_economy_scope_id is not null));

create function public.economy_original(target_invoice uuid) returns text
language sql stable security invoker set search_path = ''
as $$
  select encode(content, 'base64') from navi_economy.originals where invoice_id = target_invoice
$$;
revoke all on function public.economy_original(uuid) from public, anon, authenticated;
grant execute on function public.economy_original(uuid) to authenticated;

alter table public.invoices add column owner_email_notice boolean not null default false;
alter table public.invoices drop constraint invoices_email_evidence;
alter table public.invoices add constraint invoices_email_evidence check (
  (not owner_email_notice and navi_economy_scope_id is null and filename is not null)
  or (not owner_email_notice and navi_economy_scope_id is not null and email_source is not null
      and provider is not null and amount_cents is not null
      and period_start is not null and period_end is not null)
  or (owner_email_notice and navi_economy_scope_id is null and filename is null
      and email_source is null and provider is not null and amount_cents is not null
      and issued_on is null and period_start is not null and period_end is not null)
);

create unique index invoices_owner_notice_period_key
  on public.invoices (expense_group_id, lower(btrim(provider)), period_start, period_end)
  where owner_email_notice;
grant insert (owner_email_notice) on public.invoices to authenticated;
create policy invoices_owner_notice_immutable on public.invoices as restrictive
  for update to authenticated using (not owner_email_notice) with check (not owner_email_notice);

create function public.register_invoice_notice(
  target_group uuid, supplier text, start_date date, end_date date, cents bigint
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  notice public.invoices;
begin
  insert into public.invoices
    (expense_group_id, provider, period_start, period_end, amount_cents, owner_email_notice)
  values (target_group, btrim(supplier), start_date, end_date, cents, true)
  on conflict (expense_group_id, lower(btrim(provider)), period_start, period_end)
    where owner_email_notice do nothing
  returning * into notice;
  if found then return notice.id; end if;

  select * into strict notice from public.invoices
  where expense_group_id = target_group and owner_email_notice
    and lower(btrim(provider)) = lower(btrim(supplier))
    and period_start = start_date and period_end = end_date;
  if notice.amount_cents is distinct from cents then
    raise exception using errcode = '23505', message = 'Invoice notice amount differs';
  end if;
  return notice.id;
end
$$;
revoke all on function public.register_invoice_notice(uuid,text,date,date,bigint) from public, anon;
grant execute on function public.register_invoice_notice(uuid,text,date,date,bigint) to authenticated;

create table public.invoice_notice_originals (
  invoice_id uuid primary key references public.invoices (id) on delete cascade,
  filename text not null check (
    length(filename) between 5 and 255 and lower(right(filename, 4)) = '.pdf'
    and filename !~ '[[:cntrl:]/]' and strpos(filename, chr(92)) = 0
  ),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$')
);
alter table public.invoice_notice_originals enable row level security;
alter table public.invoice_notice_originals force row level security;
revoke all on public.invoice_notice_originals from public, anon, authenticated;
grant select, insert on public.invoice_notice_originals to authenticated;

create policy invoice_notice_originals_owner_read on public.invoice_notice_originals
  for select to authenticated using (exists (
    select 1 from public.invoices i
    where i.id = invoice_id and i.owner_email_notice and i.user_id = (select auth.uid())
  ));
create policy invoice_notice_originals_owner_attach on public.invoice_notice_originals
  for insert to authenticated with check (
    exists (select 1 from public.invoices i
      where i.id = invoice_id and i.owner_email_notice and i.user_id = (select auth.uid()))
    and exists (select 1 from storage.objects o
      where o.bucket_id = 'documents' and o.name = (select auth.uid())::text
        || '/invoice-notices/' || invoice_id::text || '/' || sha256 || '.pdf')
  );

-- The Storage API cannot remove or replace a notice original during or after linking.
create policy documents_notice_original_insert on storage.objects as restrictive
  for insert to authenticated with check (
    bucket_id <> 'documents' or (storage.foldername(name))[2] is distinct from 'invoice-notices'
    or exists (select 1 from public.invoices i
      where i.id::text = (storage.foldername(name))[3] and i.owner_email_notice
        and i.user_id = (select auth.uid())
        and name ~ '^[0-9a-f-]+/invoice-notices/[0-9a-f-]+/[0-9a-f]{64}[.]pdf$')
  );
create policy documents_notice_original_no_update on storage.objects as restrictive
  for update to authenticated
    using (bucket_id <> 'documents' or (storage.foldername(name))[2] is distinct from 'invoice-notices')
    with check (bucket_id <> 'documents' or (storage.foldername(name))[2] is distinct from 'invoice-notices');
create policy documents_notice_original_no_delete on storage.objects as restrictive
  for delete to authenticated
    using (bucket_id <> 'documents' or (storage.foldername(name))[2] is distinct from 'invoice-notices');


commit;
