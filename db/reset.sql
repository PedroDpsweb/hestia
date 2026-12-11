-- DESTRUCTIVE: drops everything schema.sql creates, data included. Run schema.sql afterwards.
-- The "documents" storage bucket is kept: Supabase refuses to delete storage rows through SQL,
-- so empty it from the dashboard or the Storage API if it must go too.

begin;

drop function if exists public.navi_demo_expenses();
drop function if exists public.economy_original(uuid);
drop schema if exists navi_economy cascade;
drop schema if exists navi_pilot cascade;

drop policy if exists documents_bucket_owner_only on storage.objects;

drop table if exists
  public.invoices,
  public.expense_groups,
  public.documents,
  public.expenses,
  public.contracts,
  public.elements,
  public.floor_plans,
  public.spaces
cascade;

drop function if exists public.ensure_main_floor(uuid);
drop function if exists public.create_dwelling_floor();
drop function if exists public.check_space_parent();

drop function if exists public.delete_dwelling_floor(uuid, uuid, text, uuid[]);
drop function if exists public.guard_dwelling_floor();
drop function if exists public.floor_has_linked_data(uuid[]);
drop function if exists public.list_dwelling_floors(uuid);

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'hestia_navi_economy') then
    revoke usage on schema public from hestia_navi_economy;
    drop owned by hestia_navi_economy;
    drop role hestia_navi_economy;
  end if;
  if exists (select 1 from pg_roles where rolname = 'hestia_navi_reader') then
    revoke usage on schema auth, public from hestia_navi_reader;
    drop owned by hestia_navi_reader;
    drop role hestia_navi_reader;
  end if;
  if exists (select 1 from pg_roles where rolname = 'hestia_navi') then
    revoke usage on schema public from hestia_navi;
    drop role hestia_navi;
  end if;
end
$$;

commit;
