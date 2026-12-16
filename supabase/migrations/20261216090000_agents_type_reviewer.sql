-- Migration: agents.type, a third kind: `reviewer`
--
-- /magic:review on a colleague's pull request opens a session of its own kind. It owns
-- neither the branch nor the PR it reads, so the coder's statuses, right column and
-- notifications are all wrong for it. The skill declares the type over the desktop's local
-- /metadata route once it has found the PR, as /magic:plan does for `planner` (see
-- 20260822090000_agents_type.sql, which holds the reasons for the column).
--
-- TO DEPLOY BEFORE THE DESKTOP THAT SENDS IT: `type` is part of the row the app upserts, so
-- the old constraint would refuse a reviewer's whole row, not this one field.
--
-- `user_settings.default_agent_type` keeps its two values on purpose: a session becomes a
-- reviewer when a PR is found, and is never opened as one.

alter table public.agents drop constraint if exists agents_type_check;
alter table public.agents add constraint agents_type_check
  check (type is null or type in ('coder', 'planner', 'reviewer'));

comment on column public.agents.type is
  'What kind of agent this is: ''coder'' (implementation cycle), ''planner'' '
  '(/magic:plan) or ''reviewer'' (/magic:review on a colleague''s PR). NULL means the '
  'type was never declared: readers resolve that to ''coder'', which is what every agent '
  'was before planning existed. Set by the skills via the desktop /metadata route and by '
  'the app at creation.';
