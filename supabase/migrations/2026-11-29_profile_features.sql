-- Per-user access to private tracks and features (e.g. 'guardio'). Set by the maintainer only:
-- it is not in the column grants, so the browser cannot give itself access.
alter table public.prep_profiles add column if not exists features text[] not null default '{}';
-- Grant a track to a learner (run in the SQL editor):
--   update public.prep_profiles set features = array_append(features, 'guardio') where email = '<learner email>';
