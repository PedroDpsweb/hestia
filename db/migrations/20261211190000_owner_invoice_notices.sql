begin;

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
