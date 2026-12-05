begin;

-- Return all floors without choosing a main floor for a multi-floor dwelling.
create function public.list_dwelling_floors(dwelling_id uuid)
returns table (id uuid, name text)
language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.spaces s where s.id = dwelling_id and s.kind = 'dwelling' for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Dwelling unavailable';
  end if;
  if exists (select 1 from public.spaces s where s.parent_id = dwelling_id and s.kind <> 'floor') then
    raise exception using errcode = 'PT422', message = 'Dwelling has spaces outside its floors';
  end if;
  if not exists (select 1 from public.spaces s where s.parent_id = dwelling_id) then
    perform public.ensure_main_floor(dwelling_id);
  end if;
  return query select s.id, s.name from public.spaces s
    where s.parent_id = dwelling_id and s.kind = 'floor' order by s.created_at, s.id;
end
$$;

create function public.floor_has_linked_data(space_ids uuid[]) returns boolean
language sql security invoker set search_path = ''
as $$
  select exists (select 1 from public.documents where space_id = any(space_ids))
      or exists (select 1 from public.contracts where space_id = any(space_ids))
      or exists (select 1 from public.expenses where space_id = any(space_ids))
      or exists (select 1 from public.elements where space_id = any(space_ids))
      or exists (select 1 from public.floor_plans where space_id = any(space_ids))
$$;

-- Preserve dwelling deletion semantics; guard standalone floor deletes and moves.
create function public.guard_dwelling_floor() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.parent_id is distinct from old.parent_id then
      raise exception using errcode = '23514', message = 'Floor cannot change dwelling';
    end if;
    return new;
  end if;

  perform 1 from public.spaces where id = old.parent_id and kind = 'dwelling' for update;
  if not found then
    return old;
  end if;
  if not exists (
    select 1 from public.spaces where parent_id = old.parent_id and kind = 'floor' and id <> old.id
  ) then
    raise exception using errcode = 'PT409', message = 'Cannot delete the last floor';
  end if;
  if exists (select 1 from public.spaces where parent_id = old.id)
     or public.floor_has_linked_data(array[old.id]) then
    raise exception using errcode = 'PT422', message = 'Floor has dependent data';
  end if;
  return old;
end
$$;

create trigger guard_dwelling_floor
before delete or update of parent_id on public.spaces
for each row when (old.kind = 'floor') execute function public.guard_dwelling_floor();

create function public.delete_dwelling_floor(
  dwelling_id uuid, floor_id uuid, confirmed_name text, confirmed_rooms uuid[]
) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  floor_name text;
  room_ids uuid[];
begin
  perform 1 from public.spaces where id = dwelling_id and kind = 'dwelling' for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Dwelling unavailable';
  end if;
  select name into floor_name from public.spaces
  where id = floor_id and parent_id = dwelling_id and kind = 'floor' for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Floor unavailable';
  end if;
  if not exists (
    select 1 from public.spaces where parent_id = dwelling_id and kind = 'floor' and id <> floor_id
  ) then
    raise exception using errcode = 'PT409', message = 'Cannot delete the last floor';
  end if;

  -- These locks also block new references through the foreign keys.
  perform 1 from public.spaces where parent_id = floor_id order by id for update;
  select array(select id from public.spaces where parent_id = floor_id and kind = 'room' order by id)
  into room_ids;
  if floor_name is distinct from confirmed_name or room_ids is distinct from
    array(select unnest(confirmed_rooms) order by 1) then
    raise exception using errcode = 'PT409', message = 'Floor changed since confirmation';
  end if;
  if exists (select 1 from public.spaces where parent_id = floor_id and kind <> 'room')
     or exists (select 1 from public.spaces where parent_id = any(room_ids))
     or public.floor_has_linked_data(array_prepend(floor_id, room_ids)) then
    raise exception using errcode = 'PT422', message = 'Floor or rooms have dependent data';
  end if;

  delete from public.spaces where id = any(room_ids);
  delete from public.spaces where id = floor_id;
end
$$;

revoke all on function public.list_dwelling_floors(uuid) from public, anon;
revoke all on function public.delete_dwelling_floor(uuid, uuid, text, uuid[]) from public, anon;
revoke all on function public.floor_has_linked_data(uuid[]) from public, anon;
revoke all on function public.guard_dwelling_floor() from public, anon;
grant execute on function public.list_dwelling_floors(uuid) to authenticated;
grant execute on function public.delete_dwelling_floor(uuid, uuid, text, uuid[]) to authenticated;
grant execute on function public.floor_has_linked_data(uuid[]) to authenticated;

commit;
