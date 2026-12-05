-- Add rooms support to an existing Hestia schema without rewriting rows.
begin;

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

commit;
