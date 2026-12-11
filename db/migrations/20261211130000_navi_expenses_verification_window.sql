begin;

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

commit;
