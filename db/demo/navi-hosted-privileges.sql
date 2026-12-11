-- Isolated fixture: the hosted migration role can use Auth but cannot grant its schema.
create role navi_test_supabase_admin nologin;
create role navi_test_migrator nologin;
alter schema auth owner to navi_test_supabase_admin;
revoke usage on schema auth from hestia_navi_reader;
grant usage on schema auth to navi_test_migrator;
alter schema navi_pilot owner to navi_test_migrator;
alter table navi_pilot.scope owner to navi_test_migrator;
grant hestia_navi_reader to navi_test_migrator with inherit true, set true;

set role navi_test_migrator;
grant usage on schema auth to hestia_navi_reader;
reset role;

do $$
begin
  if has_schema_privilege('navi_test_migrator', 'auth', 'USAGE WITH GRANT OPTION')
      or has_schema_privilege('hestia_navi_reader', 'auth', 'USAGE') then
    raise exception 'hosted Auth privilege fixture is too broad';
  end if;
end
$$;
