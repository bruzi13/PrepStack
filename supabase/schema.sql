-- PrepStack: tables for the interview-prep site (its own Supabase project).
-- Run once: Supabase -> SQL Editor -> New query -> paste -> Run. Safe to run again.

create table if not exists public.prep_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  role_key text,
  answers jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.prep_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  track text not null default 'main',            -- 'main' | 'ai'
  role_key text,
  title text,
  data jsonb not null default '{}',              -- summary, market notes, sources
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.prep_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.prep_plans(id) on delete cascade,
  track text not null default 'main',
  module text not null,
  title text not null,
  description text,
  kind text not null default 'concept',          -- concept | coding | design | practical | behavioral
  ord int not null default 0,
  priority int not null default 2,
  est_minutes int not null default 30,
  status text not null default 'todo',           -- todo | learning | done
  mastery real not null default 0,               -- 0..100
  reviews int not null default 0,
  interval_days real not null default 0,
  next_review date,
  last_score real,
  created_at timestamptz not null default now()
);

create table if not exists public.prep_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid references public.prep_topics(id) on delete cascade,
  topic_kind text,
  format text not null,
  choice jsonb,                                  -- why this format was picked (the algorithm's numbers)
  content jsonb not null default '{}',
  status text not null default 'ready',          -- ready | done
  score real,
  minutes real,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.prep_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid references public.prep_lessons(id) on delete cascade,
  topic_id uuid references public.prep_topics(id) on delete cascade,
  kind text not null,
  submission jsonb,
  score real,
  review jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.prep_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid references public.prep_lessons(id) on delete cascade,
  topic_kind text,
  format text not null,
  rating int check (rating between 1 and 5),
  difficulty int check (difficulty between 1 and 5),
  wanted text,
  comment text check (char_length(comment) <= 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.prep_interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  config jsonb not null default '{}',
  transcript jsonb not null default '[]',
  workspace jsonb,
  scorecard jsonb,
  score real,
  status text not null default 'live',           -- live | done
  created_at timestamptz not null default now()
);

-- One row per AI request. The site inserts the request; only the server (service role) writes the result.
create table if not exists public.prep_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  input jsonb not null default '{}',
  status text not null default 'queued',         -- queued | running | done | error
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

-- What each role needs to know right now, researched from the web. Shared by all users; written by the server only.
create table if not exists public.prep_role_maps (
  role_key text primary key,
  role_title text,
  data jsonb not null default '{}',
  sources jsonb not null default '[]',
  refreshed_at timestamptz not null default now()
);

create index if not exists prep_topics_user on public.prep_topics(user_id, track, ord);
create index if not exists prep_lessons_user on public.prep_lessons(user_id, created_at);
create index if not exists prep_attempts_user on public.prep_attempts(user_id, created_at);
create index if not exists prep_jobs_user on public.prep_jobs(user_id, created_at);

-- Row Level Security: every user sees and changes only their own rows.
do $$
declare t text;
begin
  foreach t in array array['prep_profiles','prep_plans','prep_topics','prep_feedback','prep_interviews']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

alter table public.prep_jobs enable row level security;
drop policy if exists "read own jobs" on public.prep_jobs;
create policy "read own jobs" on public.prep_jobs for select to authenticated using (user_id = auth.uid());
-- Jobs are created by the server only: it validates each request and builds the model input itself.
drop policy if exists "queue own jobs" on public.prep_jobs;

alter table public.prep_role_maps enable row level security;  -- no policies: server only

-- Anonymous averages across all learners: which lesson format works best for which kind of topic.
-- Built only from server-written attempts, and each learner counts once per (format, kind),
-- so no single account can move the averages for everyone.
create or replace function public.prep_format_priors()
returns table (format text, topic_kind text, n bigint, avg_score real)
language sql security definer set search_path = public as $$
  with per_user as (
    select l.format, coalesce(l.topic_kind, 'concept') as topic_kind, a.user_id, avg(a.score) as s
    from public.prep_attempts a join public.prep_lessons l on l.id = a.lesson_id
    where a.score is not null
    group by 1, 2, 3
  )
  select format, topic_kind, count(*), avg(s)::real from per_user group by 1, 2 having count(*) >= 5
$$;
revoke all on function public.prep_format_priors() from public;
grant execute on function public.prep_format_priors() to authenticated;


-- =====================================================================================================
-- v2 (Nov 2026): server-written results, shared lesson cache, maintainer board, usage and error records.
-- Safe to run again.
-- =====================================================================================================

-- Lessons and attempts: learners read their own; only the server writes them (scores cannot be forged).
-- A learner may still delete their own unfinished lesson (switching format).
alter table public.prep_lessons enable row level security;
alter table public.prep_attempts enable row level security;
drop policy if exists "own rows" on public.prep_lessons;
drop policy if exists "own rows" on public.prep_attempts;
drop policy if exists "read own lessons" on public.prep_lessons;
create policy "read own lessons" on public.prep_lessons for select to authenticated using (user_id = auth.uid());
drop policy if exists "delete own unfinished lessons" on public.prep_lessons;
create policy "delete own unfinished lessons" on public.prep_lessons for delete to authenticated using (user_id = auth.uid() and status = 'ready');
drop policy if exists "read own attempts" on public.prep_attempts;
create policy "read own attempts" on public.prep_attempts for select to authenticated using (user_id = auth.uid());

alter table public.prep_jobs add column if not exists request_id text;
alter table public.prep_feedback add column if not exists content_error boolean not null default false;

-- Canonical topics shared by everyone. Shared lessons are generated only from this text, never from a learner's input.
create table if not exists public.prep_topic_catalog (
  topic_key   text primary key,
  title       text not null,
  description text not null default '',
  kind        text not null,
  aliases     text[] not null default '{}',
  origin      text not null default 'plan',      -- plan | learner_request
  created_at  timestamptz not null default now()
);
alter table public.prep_topics add column if not exists topic_key text references public.prep_topic_catalog(topic_key);

-- One generated lesson body per key, served to every learner the key fits.
create table if not exists public.prep_lesson_templates (
  id             uuid primary key default gen_random_uuid(),
  topic_key      text not null references public.prep_topic_catalog(topic_key),
  format         text not null,
  level_band     text not null check (level_band in ('junior','mid','senior')),
  lang           text not null default 'he',
  variant        text not null check (variant in ('full','review')),
  prompt_version int  not null,
  version        int  not null default 1,
  status         text not null default 'generating' check (status in ('generating','ready','stale','retired','failed')),
  lease_until    timestamptz,
  content        jsonb,
  content_hash   text,
  uses           int not null default 0,
  created_at     timestamptz not null default now(),
  refreshed_at   timestamptz
);
-- Single flight: at most one live (generating or ready) template per key. A stale one may sit beside it.
create unique index if not exists prep_templates_live on public.prep_lesson_templates
  (topic_key, format, level_band, lang, variant, prompt_version) where status in ('generating','ready');

-- 4 to 6 end-of-lesson tests per template, so a review does not repeat a test the learner saw.
create table if not exists public.prep_test_bank (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.prep_lesson_templates(id) on delete cascade,
  test        jsonb not null,
  status      text not null default 'active' check (status in ('active','retired')),
  uses        int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists prep_test_bank_template on public.prep_test_bank(template_id);

alter table public.prep_lessons add column if not exists template_id uuid references public.prep_lesson_templates(id) on delete set null;
alter table public.prep_lessons add column if not exists test_id uuid references public.prep_test_bank(id) on delete set null;
alter table public.prep_lessons add column if not exists personal jsonb;

-- Learner requests ("I also want to learn X"): classified; general ones wait for a maintainer's review.
create table if not exists public.prep_topic_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  request     text not null check (char_length(request) <= 2000),
  scope       text not null check (scope in ('private','general')),
  title       text, description text, kind text,
  status      text not null default 'pending' check (status in ('pending','approved','rejected','private')),
  topic_key   text references public.prep_topic_catalog(topic_key),
  decided_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);

-- Settings maintainers change from the board (for example the share of learners on cached lessons).
create table if not exists public.ops_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
insert into public.ops_settings (key, value) values ('lesson_cache_percent', '10') on conflict (key) do nothing;

-- Maintainers: who can open the board. The project owner is the first one.
create table if not exists public.prep_maintainers (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  email    text,
  added_at timestamptz not null default now()
);
insert into public.prep_maintainers (user_id, email)
  select id, email from auth.users where lower(email) = 'ezrabard@gmail.com'
  on conflict (user_id) do nothing;

-- Every Claude call: tokens and cost, for the cost board. Written by the server only.
create table if not exists public.ops_ai_usage (
  id            bigint generated always as identity primary key,
  user_id       uuid references auth.users(id) on delete set null,
  request_id    text,
  feature       text not null,
  model         text not null,
  input_tokens  int not null default 0,
  output_tokens int not null default 0,
  cache_read_tokens  int not null default 0,
  cache_write_tokens int not null default 0,
  web_searches  int not null default 0,
  cost_usd      numeric(12,6) not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists ops_ai_usage_time on public.ops_ai_usage(created_at);

-- Errors from the browser and the server, for the board.
create table if not exists public.ops_events (
  id          bigint generated always as identity primary key,
  level       text not null default 'error',
  source      text not null,                   -- web | server
  event       text not null,
  message     text,
  detail      jsonb,
  user_id     uuid,
  request_id  text,
  created_at  timestamptz not null default now()
);
create index if not exists ops_events_time on public.ops_events(created_at);

-- Shared tables: readable where learners need them, written by the server only.
alter table public.prep_topic_catalog enable row level security;
alter table public.prep_lesson_templates enable row level security;
alter table public.prep_test_bank enable row level security;
alter table public.prep_topic_requests enable row level security;
alter table public.ops_settings enable row level security;
alter table public.prep_maintainers enable row level security;
alter table public.ops_ai_usage enable row level security;
alter table public.ops_events enable row level security;
drop policy if exists "read catalog" on public.prep_topic_catalog;
create policy "read catalog" on public.prep_topic_catalog for select to authenticated using (true);
drop policy if exists "read own requests" on public.prep_topic_requests;
create policy "read own requests" on public.prep_topic_requests for select to authenticated using (user_id = auth.uid());
drop policy if exists "am i a maintainer" on public.prep_maintainers;
create policy "am i a maintainer" on public.prep_maintainers for select to authenticated using (user_id = auth.uid());

-- Weekly: templates that learners rate poorly or report as wrong go stale and are regenerated the next time
-- someone opens them. Tests nobody can pass are retired. At most one regeneration per key per week.
create or replace function public.prep_mark_stale_templates()
returns int language plpgsql security definer set search_path = public as $fn$
declare n int := 0;
begin
  with stats as (
    select l.template_id, count(*) as uses, avg(f.rating) as rating, count(*) filter (where f.content_error) as reports
    from public.prep_feedback f join public.prep_lessons l on l.id = f.lesson_id
    where l.template_id is not null group by 1
  )
  update public.prep_lesson_templates t set status = 'stale'
  from stats s
  where s.template_id = t.id and t.status = 'ready'
    and coalesce(t.refreshed_at, t.created_at) < now() - interval '7 days'
    and ((s.uses >= 10 and s.rating < 3) or s.reports >= 3);
  get diagnostics n = row_count;

  update public.prep_test_bank b set status = 'retired'
  where b.status = 'active' and b.uses >= 10
    and (select avg(a.score) from public.prep_attempts a join public.prep_lessons l on l.id = a.lesson_id where l.test_id = b.id) < 20;
  return n;
end $fn$;
revoke all on function public.prep_mark_stale_templates() from public;

-- Server-side counters (the service role calls these; no client grant).
create or replace function public.prep_bump_uses(p_template uuid, p_test uuid)
returns void language sql security definer set search_path = public as $fn$
  update public.prep_lesson_templates set uses = uses + 1 where id = p_template;
  update public.prep_test_bank set uses = uses + 1 where id = p_test;
$fn$;
revoke all on function public.prep_bump_uses(uuid, uuid) from public;

-- ---------------------------------------------------------------------------------------------------------
-- Mistakes notebook: what the learner got wrong (lesson tests, the grader's review, mock interviews, daily
-- practice), brought back on a Leitner schedule (box 1-5) until answered right from the last box.
create table if not exists public.prep_mistakes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid references public.prep_topics(id) on delete set null,
  topic_title text not null default '',
  source text not null check (source in ('test','review','interview','practice')),
  kind text not null check (kind in ('choice','recall')),
  prompt text not null check (char_length(prompt) <= 4000),
  answer text not null default '' check (char_length(answer) <= 4000),
  explanation text not null default '' check (char_length(explanation) <= 4000),
  options jsonb,
  correct_option int,
  box int not null default 1 check (box between 1 and 5),
  due_on date not null default current_date,
  reviews int not null default 0,
  last_result boolean,
  resolved boolean not null default false,
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists prep_mistakes_due on public.prep_mistakes(user_id, resolved, due_on);
alter table public.prep_mistakes enable row level security;
drop policy if exists "own rows" on public.prep_mistakes;
create policy "own rows" on public.prep_mistakes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------
-- Users table columns, auth sync trigger and column permissions (also in supabase/migrations/2026-11-29_profiles_columns.sql)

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

-- ---------------------------------------------------------------
-- Authored tracks (e.g. 'guardio'): one active plan per learner, and each authored lesson once per plan,
-- even if the track page is opened in two tabs at once.
create unique index if not exists prep_plans_one_active_authored
  on public.prep_plans (user_id, track) where active and track not in ('main', 'ai');
create unique index if not exists prep_topics_authored_once
  on public.prep_topics (plan_id, topic_key) where topic_key like 'authored/%';

-- ---------------------------------------------------------------
-- Per-user access to private tracks and features (e.g. 'guardio'). Set by the maintainer only:
-- it is not in the column grants, so the browser cannot give itself access.
alter table public.prep_profiles add column if not exists features text[] not null default '{}';
-- Grant a track to a learner (run in the SQL editor):
--   update public.prep_profiles set features = array_append(features, 'guardio') where email = '<learner email>';

-- ---------------------------------------------------------------
-- Authored lessons in the topic catalog, so learners' topics can reference them. Generated by scripts/authored-catalog-sql.ts.
insert into public.prep_topic_catalog (topic_key, title, description, kind, origin) values
  ('authored/guardio/rl-why', 'למה Rate Limiting: מטרות, מפתחות ו-429', 'Rate Limiting מול Throttling ו-Load Shedding, לפי מה מגבילים (User, IP, API Key, Tenant), Global מול Per-user, HTTP 429 ו-Retry-After, Gateway מול Application Layer.', 'concept', 'authored'),
  ('authored/guardio/rl-algorithms', 'חמשת האלגוריתמים ומה כל אחד מקריב', 'Fixed Window, Sliding Window Log, Sliding Window Counter, Token Bucket ו-Leaky Bucket: Bursts, Fairness, Precision, Memory ו-Performance.', 'concept', 'authored'),
  ('authored/guardio/rl-distributed', 'Rate Limiting מבוזר עם Redis: אטומיות ו-Lua', 'Counters משותפים, Race Conditions בין שרתים, INCR/EXPIRE, Lua Scripts, שעונים, ו-Local + Global hybrid.', 'concept', 'authored'),
  ('authored/guardio/rl-scale-failure', 'Redis תחת עומס וכשל: Hot Keys, Fail Open/Closed ו-Multi-region', 'Hot Keys ו-Bottlenecks ב-Redis, Sharding ו-Replication, מה קורה כש-Redis נופל, Fail Open מול Fail Closed, ו-Consistency בין Regions.', 'concept', 'authored'),
  ('authored/guardio/rl-design', 'תרגיל: Distributed Rate Limiter ל-30,000+ RPS', 'תכנון מלא: אלגוריתם, מיקום האכיפה, Storage, Consistency, Latency, Failure Handling ו-Scaling.', 'practical', 'authored'),
  ('authored/guardio/hs-latency-capacity', 'Throughput, Latency, P99 ו-Capacity Planning', 'RPS/QPS, Little''s Law, Percentiles, הערכת עומסים מהירה, Load Testing ו-Performance Testing.', 'concept', 'authored'),
  ('authored/guardio/hs-scaling-lb', 'Scaling ו-Load Balancing', 'Horizontal מול Vertical, אלגוריתמי Load Balancing, L4 מול L7, Stateless ו-Sticky Sessions, Auto Scaling, API Gateway, Reverse Proxy ו-CDN.', 'concept', 'authored'),
  ('authored/guardio/hs-caching', 'Caching בסקייל: אסטרטגיות, Invalidation ו-Stampede', 'Cache Aside, Write Through, Write Behind, Invalidation, TTL, Cache Stampede, Hot Keys ו-Thundering Herd.', 'concept', 'authored'),
  ('authored/guardio/hs-overload', 'עומס יתר: Backpressure, Load Shedding ו-Graceful Degradation', 'מה עושים כשהביקוש גדול מהקיבולת, איך מזהים Bottleneck ואיך נכשלים בצורה מבוקרת.', 'concept', 'authored'),
  ('authored/guardio/hs-design', 'תרגיל: API ל-50,000 RPS עם Latency נמוך', 'תכנון API לבדיקת מוניטין של URL בסקייל גבוה, עם הערכת קיבולת, Caching ותוכנית לעומס יתר.', 'practical', 'authored'),
  ('authored/guardio/rel-queues', 'Queues ו-Event-driven: Workers, Consumer Groups ו-Delivery Semantics', 'Sync מול Async, SQS/Kafka/RabbitMQ, Consumer Groups, At Most/At Least/Exactly Once וההסתייגויות, Dead Letter Queues.', 'concept', 'authored'),
  ('authored/guardio/rel-retries', 'Retries, Backoff, Jitter, Timeouts ו-Idempotency', 'איך מנסים שוב בלי להפיל את המערכת, איך בוחרים Timeout, ואיך מוודאים שעיבוד כפול לא גורם נזק.', 'concept', 'authored'),
  ('authored/guardio/rel-resilience', 'Circuit Breakers, Bulkheads ו-Partial Failures', 'בידוד כשלים, Eventual Consistency, תיאום מבוזר (Leases, Fencing) ו-Observability: Metrics, Tracing, Logging.', 'concept', 'authored'),
  ('authored/guardio/rel-design', 'תרגיל: Event Pipeline אמין למיליוני אירועים ביום', 'Pipeline שמעבד אירועי אבטחה, שורד נפילות של Workers ולא מאבד ולא מכפיל תוצאות.', 'practical', 'authored'),
  ('authored/guardio/db-modeling', 'SQL מול NoSQL, Indexes, N+1 ו-Connection Pooling', 'בחירת Storage לפי Access Pattern, Data Modeling at Scale, אינדקסים, אופטימיזציית שאילתות ו-Connection Pools.', 'concept', 'authored'),
  ('authored/guardio/db-transactions', 'Transactions, Isolation Levels ו-Locking', 'אנומליות, רמות Isolation, Optimistic מול Pessimistic Locking ו-Deadlocks.', 'concept', 'authored'),
  ('authored/guardio/db-scale', 'Replication, Read Replicas, Sharding ו-Hot Partitions', 'Replication lag, Read-your-writes, Partitioning, בחירת Shard Key, Hot Partitions ומודלי Consistency.', 'concept', 'authored'),
  ('authored/guardio/db-design', 'תרגיל: אחסון High-throughput לפלטפורמת אבטחה', 'ארכיטקטורת נתונים לאירועי אבטחה: כתיבה מהירה, שאילתות לפי לקוח וזמן, ושמירה ארוכת טווח.', 'practical', 'authored'),
  ('authored/guardio/sd-method', 'שיטת העבודה: מהבהרה ועד ארכיטקטורה', 'עשרת השלבים: שאלות הבהרה, Functional ו-Non-functional Requirements, Capacity Estimation, High-level Architecture, רכיבים ו-Data Flow. עם תשובות חלשות מול חזקות.', 'concept', 'authored'),
  ('authored/guardio/sd-defend', 'להגן על התכנון: Bottlenecks, כשלים ושאלות המשך', 'איך מזהים את החלק המסוכן בתכנון, מנתחים תרחישי כשל, מציגים Trade-offs ועונים כשהמראיין משנה דרישות.', 'concept', 'authored'),
  ('authored/guardio/final-exam', 'מבחן מסכם: High Scale Backend ברמת Mid/Senior', 'שאלות הבנה, ארכיטקטורה, בחירת פתרון לפי אילוצים, Bottlenecks, תרחישי כשל ותרחיש System Design מלא.', 'practical', 'authored')
on conflict (topic_key) do update set title = excluded.title, description = excluded.description, kind = excluded.kind, origin = 'authored';

-- ---------------------------------------------------------------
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
