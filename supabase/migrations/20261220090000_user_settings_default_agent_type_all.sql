-- Migration: user_settings.default_agent_type takes every session type
--
-- 20260822090100 allowed 'coder' and 'planner' only. A new session may now open as any of
-- the four kinds agents.type knows (20261216090000 added 'reviewer', 20261217090000
-- 'global'): someone who mostly reviews, or mostly asks questions, picks that once.

alter table public.user_settings drop constraint if exists user_settings_default_agent_type_check;
alter table public.user_settings add constraint user_settings_default_agent_type_check
  check (default_agent_type is null or default_agent_type in ('coder', 'planner', 'reviewer', 'global'));

comment on column public.user_settings.default_agent_type is
  'Kind given to a newly created agent: ''coder'', ''planner'', ''reviewer'' or ''global''. '
  'NULL = never chosen; the app defaults to ''coder''.';
