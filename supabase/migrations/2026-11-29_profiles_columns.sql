-- Users table, organized: the facts we query or show get their own columns; the raw questionnaire stays in `answers`.
-- Passwords are never stored here: Supabase Auth keeps them (bcrypt, salted) in auth.users.
-- Additive only, safe to run twice.

alter table public.prep_profiles
  add column if not exists email          text,
  add column if not exists avatar_url     text,
  add column if not exists auth_providers text[] not null default '{}',   -- e.g. {email,google}
  add column if not exists role_title     text,
  add column if not exists current_level  text,
  add column if not exists target_level   text,
  add column if not exists stack          text,
  add column if not exists interview_date date,
  add column if not exists weekly_hours   smallint,
  add column if not exists interview_lang text,
  add column if not exists locale         text not null default 'he',
  add column if not exists timezone       text,
  add column if not exists onboarded_at   timestamptz,
  add column if not exists last_active_at timestamptz;

do $$ begin
  alter table public.prep_profiles add constraint prep_profiles_same_user    check (id = user_id);
  alter table public.prep_profiles add constraint prep_profiles_current_lvl check (current_level in ('student','junior','mid','senior','staff'));
  alter table public.prep_profiles add constraint prep_profiles_target_lvl  check (target_level in ('junior','mid','senior','staff'));
  alter table public.prep_profiles add constraint prep_profiles_hours       check (weekly_hours between 1 and 80);
  alter table public.prep_profiles add constraint prep_profiles_lang        check (interview_lang in ('he','en','both'));
exception when duplicate_object then null; end $$;

create unique index if not exists prep_profiles_email on public.prep_profiles (lower(email));

-- Account facts come from auth.users, never from the browser.
create or replace function public.sync_profile_from_auth() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.prep_profiles (id, user_id, email, display_name, avatar_url, auth_providers, last_active_at)
  values (
    new.id, new.id, new.email,
    coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'),
    coalesce(array(select jsonb_array_elements_text(new.raw_app_meta_data->'providers')), '{}'),
    new.last_sign_in_at)
  on conflict (id) do update set
    email          = excluded.email,
    avatar_url     = coalesce(excluded.avatar_url, public.prep_profiles.avatar_url),
    auth_providers = excluded.auth_providers,
    last_active_at = coalesce(excluded.last_active_at, public.prep_profiles.last_active_at),
    display_name   = coalesce(public.prep_profiles.display_name, excluded.display_name);
  return new;
end $$;
revoke all on function public.sync_profile_from_auth() from public, anon, authenticated;

drop trigger if exists prep_profile_on_signup on auth.users;
create trigger prep_profile_on_signup after insert on auth.users
  for each row execute function public.sync_profile_from_auth();

drop trigger if exists prep_profile_on_auth_change on auth.users;
create trigger prep_profile_on_auth_change
  after update of email, last_sign_in_at, raw_app_meta_data, raw_user_meta_data on auth.users
  for each row execute function public.sync_profile_from_auth();

-- The browser may change only the learner's own settings. Email, providers and activity are written by the trigger above.
revoke all on public.prep_profiles from anon;
revoke insert, update on public.prep_profiles from authenticated;
grant insert (id, user_id, display_name, role_key, answers, role_title, current_level, target_level, stack,
              interview_date, weekly_hours, interview_lang, locale, timezone, onboarded_at, updated_at)
  on public.prep_profiles to authenticated;
grant update (id, user_id, display_name, role_key, answers, role_title, current_level, target_level, stack,
              interview_date, weekly_hours, interview_lang, locale, timezone, onboarded_at, updated_at)
  on public.prep_profiles to authenticated;

-- Fill email / photo / providers for everyone who already signed up (and create missing profiles).
insert into public.prep_profiles (id, user_id, email, display_name, avatar_url, auth_providers, last_active_at)
select u.id, u.id, u.email,
       coalesce(u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
       coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture'),
       coalesce(array(select jsonb_array_elements_text(u.raw_app_meta_data->'providers')), '{}'),
       u.last_sign_in_at
from auth.users u
on conflict (id) do update set
  email = excluded.email, avatar_url = excluded.avatar_url,
  auth_providers = excluded.auth_providers, last_active_at = excluded.last_active_at;

-- The questionnaire columns (role_title, levels, stack, ...) are filled from `answers` in the next step.
