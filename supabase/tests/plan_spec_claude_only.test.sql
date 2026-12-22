-- pgTAP: a plan's text is written by its author's Claude agent, and by no hand.
--
-- Covers 20261222090000_plan_spec_claude_only.sql. Every write is a RAW statement as the
-- user whose app would send it: what is pinned is that the database refuses what the page
-- no longer offers, including to the author.
--
-- Harness: see plan_comments.test.sql.

begin;
select plan(9);

insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'u1@example.com', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'u2@example.com', now(), now());
insert into public.organizations (id, name, created_by)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Org A', '22222222-2222-2222-2222-222222222222');
insert into public.memberships (org_id, user_id, role)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'user'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'admin');
insert into public.repositories (id, owner_id, org_id, name)
values ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'team-a');
insert into public.plan_sessions (id, owner_id, repo_id, slug, spec_key, title, idea, spec, status, edit_policy)
values ('e0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'd0000000-0000-0000-0000-000000000001', 'team-feature', 'team-key', 'Team feature', 'Idea', 'v0', 'planning', 'org');

-- 1-3. The author's own hand, on each of the three.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
set local request.headers = '{}';
select throws_ok(
  $sql$ update public.plan_sessions set spec = 'by hand' where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  '42501', NULL, 'the author cannot rewrite the spec by hand'
);
select throws_ok(
  $sql$ update public.plan_sessions set title = 'by hand' where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  '42501', NULL, 'the author cannot rewrite the title by hand'
);
select throws_ok(
  $sql$ update public.plan_sessions set idea = 'by hand' where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  '42501', NULL, 'the author cannot rewrite the idea by hand'
);

-- 4. The status stays a person's, and a write carrying the same text is not a rewrite.
select lives_ok(
  $sql$ update public.plan_sessions set status = 'planned', spec = 'v0' where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  'the author sets the status by hand'
);

-- 5-7. An admin the edit policy names: the status, never the text, even claiming the agent's header.
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222"}';
select lives_ok(
  $sql$ update public.plan_sessions set status = 'in_progress' where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  'a member the policy names sets the status'
);
select throws_ok(
  $sql$ update public.plan_sessions set spec = 'by B' where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  '42501', NULL, 'a member the policy names cannot rewrite the spec'
);
set local request.headers = '{"x-magic-plan-source":"agent"}';
select throws_ok(
  $sql$ update public.plan_sessions set spec = 'by B' where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  '42501', NULL, 'the agent header is believed from the owner alone'
);

-- 8-9. The author's agent writes all three.
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
select lives_ok(
  $sql$ update public.plan_sessions set spec = 'v1', title = 'T1', idea = 'I1' where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  'the author''s agent uploads the plan'
);
reset role;
select results_eq(
  $sql$ select spec, title, idea from public.plan_sessions where id = 'e0000000-0000-0000-0000-000000000001' $sql$,
  $sql$ values ('v1'::text, 'T1'::text, 'I1'::text) $sql$,
  'and only the agent''s text is there'
);

select * from finish();
rollback;
