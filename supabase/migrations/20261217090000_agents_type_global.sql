-- Migration: agents.type, a fourth kind: `global`
--
-- A session about no ticket in particular: a refactor across the repo, a release, questions.
-- It has no step, no ticket and no workflow status, so the coder's right column and the
-- left column's step marks say nothing true about it. The person switches it on from the
-- session's header in the desktop, or opens one as such from the sidebar; /magic:start and
-- /magic:continue turn it back into a `coder` when it takes up a ticket.
--
-- TO DEPLOY BEFORE THE DESKTOP THAT SENDS IT: `type` is part of the row the app upserts, so
-- the old constraint would refuse a global session's whole row, not this one field.
--
-- `user_settings.default_agent_type` keeps its two values: a global session is picked per
-- session, never as the default.

alter table public.agents drop constraint if exists agents_type_check;
alter table public.agents add constraint agents_type_check
  check (type is null or type in ('coder', 'planner', 'reviewer', 'global'));

comment on column public.agents.type is
  'What kind of agent this is: ''coder'' (implementation cycle), ''planner'' '
  '(/magic:plan), ''reviewer'' (/magic:review on a colleague''s PR) or ''global'' (a '
  'session about no ticket in particular). NULL means the type was never declared: '
  'readers resolve that to ''coder'', which is what every agent was before planning '
  'existed. Set by the skills via the desktop /metadata route and by the app.';
