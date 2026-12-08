begin;

grant update (name), delete on public.expense_groups to authenticated;

commit;
