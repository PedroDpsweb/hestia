begin;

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
