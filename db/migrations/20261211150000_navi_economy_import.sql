begin;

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

commit;
