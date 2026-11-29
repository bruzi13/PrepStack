-- Authored tracks (e.g. 'guardio'): one active plan per learner, and each authored lesson once per plan,
-- even if the track page is opened in two tabs at once.
create unique index if not exists prep_plans_one_active_authored
  on public.prep_plans (user_id, track) where active and track not in ('main', 'ai');
create unique index if not exists prep_topics_authored_once
  on public.prep_topics (plan_id, topic_key) where topic_key like 'authored/%';
