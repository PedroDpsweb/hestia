begin;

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

grant update (provider, issued_on, period_start, period_end, amount_cents)
  on public.invoices to authenticated;

commit;
