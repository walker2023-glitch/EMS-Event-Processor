-- Run on the explicitly selected development DB after its initial schema.
-- Retain every legacy value; never infer that a completed task means a confirmed event.
begin;
alter table public.events add column legacy_planning_status text;
update public.events set legacy_planning_status=planning_status
  where planning_status not in ('Not reviewed','Needs discussion','Ready to plan','Confirmed');
alter table public.events drop constraint events_planning_status_check;
update public.events set planning_status='Needs discussion',updated_at=now()
  where legacy_planning_status is not null;
alter table public.events add constraint events_planning_status_check
  check (planning_status in ('Not reviewed','Needs discussion','Ready to plan','Confirmed'));
commit;
