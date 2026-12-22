-- Migration: a plan's text is Claude's to write, and nobody's by hand
--
-- 20260923100000 let every member of a plan's organization rewrite its spec from the app,
-- and 20260924090000 let the author say which of them. The app no longer has an editor: a
-- plan is written by /magic:plan and reworked by /magic:plan-change, both on the author's
-- machine. This holds the database to the same rule, for a raw request and for an app
-- version that still draws the editor (its save comes back 42501, which it reads as
-- `denied`, keeping the draft on screen).
--
-- WHAT IS REFUSED: a change of `spec`, `title` or `idea` by a signed-in user, unless the
-- request is the plan's OWNER uploading their agent's work, which is what
-- `plan_request_is_agent` (20260923150000) answers. The author's own hand is refused too.
--
-- WHAT IS NOT: the status, the edit policy, the comments, the links and the invitations stay
-- a person's. `edit_policy` therefore no longer names who may rewrite a plan, only who may
-- see it and set its status; the policy and its functions are unchanged.
--
-- WHAT IT CANNOT PROVE. The header is the owner's app speaking for its agent: it uploads the
-- spec file whoever last saved it, so an author who opens `.magic/spec-*.md` in a text
-- editor is still uploaded as their agent. The rule is about what the product offers and
-- what other people may write, not a proof of authorship.
--
-- A TRIGGER OF ITS OWN rather than three more lines in `plan_sessions_guard_member_edit`:
-- that one is about people who are not the author, this one is about everyone.
--
-- Only when a value actually CHANGES, so a write that carries the same text is not refused.
-- System paths (SECURITY DEFINER derivations, referential actions, the SQL console) do not
-- run as `authenticated` and are not judged, as in the member guard.

create or replace function public.plan_sessions_guard_spec_from_hands()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if current_user = 'authenticated'
     and (new.spec is distinct from old.spec
          or new.title is distinct from old.title
          or new.idea is distinct from old.idea)
     and not public.plan_request_is_agent(old.owner_id) then
    raise exception 'the text of a plan is written by its author''s Claude agent, never by hand'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function public.plan_sessions_guard_spec_from_hands() is
  'Refuse a change of a plan session''s spec, title or idea by a signed-in user unless the '
  'request is its owner''s app uploading its agent''s work (plan_request_is_agent). '
  'Trigger-only.';

revoke execute on function public.plan_sessions_guard_spec_from_hands() from public;

drop trigger if exists guard_spec_from_hands on public.plan_sessions;
create trigger guard_spec_from_hands
  before update on public.plan_sessions
  for each row execute function public.plan_sessions_guard_spec_from_hands();

comment on column public.plan_sessions.edit_policy is
  'Who besides the author may see this plan and set its status. ''personal'' (the default '
  'for new plans): nobody, the organization does not even see it, admins included. Otherwise '
  'every member of its organization reads it, and the policy names who may set the status: '
  '''org'' (every member), ''admins'' (the organization''s admins), ''invited'' (the admins '
  'and the members listed in plan_collaborators). Nobody it names may write the spec, which '
  'is the author''s agent''s alone (guard_spec_from_hands). Set by the author or an org '
  'admin; only the author may set or leave ''personal''.';
