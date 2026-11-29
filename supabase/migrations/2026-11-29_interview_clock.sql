-- Interview clock and finishing, kept by the database rather than the browser:
-- ends_at is fixed when the interview is created (from config.minutes) and cannot be changed afterwards,
-- so a reload or a changed system clock does not give time back. status 'scoring' marks a debrief in progress,
-- so the scorecard is produced once even if "finish" is pressed twice or time runs out during a manual finish.
alter table public.prep_interviews
  add column if not exists ends_at            timestamptz,
  add column if not exists finished_at        timestamptz,
  add column if not exists debrief_started_at timestamptz;

-- Existing interviews first (the trigger below keeps ends_at fixed once set).
update public.prep_interviews
set ends_at = created_at + make_interval(mins => greatest(1, least(120, coalesce((config->>'minutes')::numeric, 30)::int)))
where ends_at is null;

create or replace function public.prep_interview_clock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.ends_at := new.created_at + make_interval(mins => greatest(1, least(120, coalesce((new.config->>'minutes')::numeric, 30)::int)));
  else
    new.created_at := old.created_at;
    new.ends_at := old.ends_at;
  end if;
  return new;
end $$;

drop trigger if exists prep_interview_clock on public.prep_interviews;
create trigger prep_interview_clock before insert or update on public.prep_interviews
  for each row execute function public.prep_interview_clock();
