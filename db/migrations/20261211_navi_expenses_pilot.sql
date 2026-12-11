-- Navi's database login starts disabled. Its password is provisioned outside SQL files.
begin;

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
grant usage on schema auth, public to hestia_navi_reader;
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

commit;
