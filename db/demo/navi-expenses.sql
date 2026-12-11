-- Synthetic data only. The scope's enabled flag keeps its false default.
insert into auth.users (id, email, aud, role) values
  ('71000000-0000-4000-8000-000000000001', 'navi-demo@hestia.invalid', 'authenticated', 'authenticated'),
  ('71000000-0000-4000-8000-000000000002', 'other-demo@hestia.invalid', 'authenticated', 'authenticated'),
  ('71000000-0000-4000-8000-000000000003', 'demo-reader@hestia.invalid', 'authenticated', 'authenticated');

insert into public.spaces (id, user_id, kind, name) values
  ('72000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001', 'dwelling', 'Navi demo dwelling'),
  ('72000000-0000-4000-8000-000000000002', '71000000-0000-4000-8000-000000000001', 'dwelling', 'Second demo dwelling'),
  ('72000000-0000-4000-8000-000000000003', '71000000-0000-4000-8000-000000000002', 'dwelling', 'Other owner demo dwelling');

insert into navi_pilot.scope (user_id, space_id, reader_user_id)
select user_id, id, '71000000-0000-4000-8000-000000000003' from public.spaces
where id = '72000000-0000-4000-8000-000000000001' and kind = 'dwelling';

insert into public.expenses (id, user_id, space_id, kind, description, amount, currency, period_start, period_end)
select item.id::uuid, spaces.user_id, spaces.id, item.kind, item.description, item.amount,
       item.currency, '2026-11-01'::date, '2026-11-30'::date
from (values
  ('73000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001', 'utility', 'Demo electricity', 10.00, 'EUR'),
  ('73000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000001', 'utility', 'Demo water', 4.50, 'USD'),
  ('73000000-0000-4000-8000-000000000003', '72000000-0000-4000-8000-000000000001', 'fee', 'Demo property fee', 8.00, 'EUR'),
  ('73000000-0000-4000-8000-000000000004', '72000000-0000-4000-8000-000000000002', 'tax', 'Second dwelling fixture', 90.00, 'EUR'),
  ('73000000-0000-4000-8000-000000000005', '72000000-0000-4000-8000-000000000003', 'tax', 'Other owner fixture', 99.00, 'EUR'),
  ('73000000-0000-4000-8000-000000000006', '72000000-0000-4000-8000-000000000001', 'fee', 'Outside pilot currency', 78.00, 'JPY')
) as item(id, space_id, kind, description, amount, currency)
join public.spaces on spaces.id = item.space_id::uuid;

insert into public.expenses (id, user_id, space_id, kind, description, amount, period_start, period_end)
select '73000000-0000-4000-8000-000000000007', user_id, id, 'fee', 'Demo floor expense', 45.00,
       '2026-11-01', '2026-11-30'
from public.spaces where parent_id = '72000000-0000-4000-8000-000000000001';

insert into public.contracts (id, user_id, space_id, kind, provider, starts_on)
select '74000000-0000-4000-8000-000000000001', user_id, space_id, 'electricity', 'Demo provider', '2026-11-01'
from navi_pilot.scope;

insert into public.expenses (id, user_id, space_id, contract_id, kind, description, amount, period_start, period_end)
select '73000000-0000-4000-8000-000000000008', user_id, space_id,
       '74000000-0000-4000-8000-000000000001', 'utility', 'Demo contract expense', 50.00,
       '2026-11-01', '2026-11-30'
from navi_pilot.scope;

insert into public.expenses (user_id, space_id, kind, description, amount, period_start, period_end)
select user_id, space_id, 'other', repeat('x', 241), 1, '2026-10-31', '2026-11-02'
from navi_pilot.scope cross join generate_series(1, 21);
