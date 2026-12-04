begin;
alter table public.issues add column updated_at timestamptz not null default now();
update public.issues set updated_at=coalesce(resolved_at,created_at);
create function public.ems_issue_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at=now();
  return new;
end $$;
revoke all on function public.ems_issue_updated_at() from public;
create trigger issue_updated_at before update on public.issues
for each row execute function public.ems_issue_updated_at();
commit;
