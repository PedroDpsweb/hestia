-- Remove the one-dwelling limit without changing existing owner data.
begin;

drop index if exists public.spaces_one_dwelling_per_user_idx;

commit;