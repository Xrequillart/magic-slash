-- pgTAP: admin_list_machine_health and admin_list_user_skill_runs.
--
-- Covers 20270102090000_admin_user_diagnosis.sql: the two guards, the grants, that one
-- person's diagnosis holds nothing of another's, and which run counts as the last.
--
-- Same impersonation caveat as every other suite: seeding happens as the owner (RLS
-- bypassed), each assertion sets a role and a `request.jwt.claims` sub. Not run by CI:
-- replay by hand before touching these functions.

begin;
select plan(17);

-- u1 is the platform admin, u2 the person diagnosed, u3 somebody else. u4 is deleted.
insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at, deleted_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'u1@example.com', now(), now(), null),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'u2@example.com', now(), now(), null),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'u3@example.com', now(), now(), null),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated', 'u4@example.com', now(), now(), now());

insert into public.platform_admins (user_id)
values ('11111111-1111-1111-1111-111111111111');

insert into public.organizations (id, name, created_by)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Org A', '22222222-2222-2222-2222-222222222222');

insert into public.machine_health_reports (user_id, device_id, report, checked_at)
values
  ('22222222-2222-2222-2222-222222222222', 'mac-old', '{"appVersion":"0.155.0"}', '2027-01-01T08:00:00Z'),
  ('22222222-2222-2222-2222-222222222222', 'mac-new', '{"appVersion":"0.156.0"}', '2027-01-02T08:00:00Z'),
  ('33333333-3333-3333-3333-333333333333', 'mac-u3',  '{"appVersion":"0.150.0"}', '2027-01-02T09:00:00Z'),
  ('44444444-4444-4444-4444-444444444444', 'mac-u4',  '{"appVersion":"0.150.0"}', '2027-01-02T09:00:00Z');

insert into public.skill_invocations (org_id, user_id, skill, occurred_at, ended_at, outcome)
values
  -- magic-pr: failed, then succeeded, the last one logged under its plugin name.
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'magic-pr',             '2027-01-01T10:00:00Z', '2027-01-01T10:05:00Z', 'failed'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'magic-slash:magic-pr', '2027-01-02T10:00:00Z', '2027-01-02T10:05:00Z', 'success'),
  -- magic-commit: the last run failed, and belongs to no org.
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'magic-commit',         '2027-01-01T10:00:00Z', '2027-01-01T10:05:00Z', 'success'),
  (null,                                   '22222222-2222-2222-2222-222222222222', 'magic-commit',         '2027-01-02T10:00:00Z', '2027-01-02T10:05:00Z', 'failed'),
  -- magic-start: still open.
  (null,                                   '22222222-2222-2222-2222-222222222222', 'magic-start',          '2027-01-02T11:00:00Z', null, null),
  -- Somebody else's, and later: the canary.
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'magic-pr',             '2027-01-02T12:00:00Z', '2027-01-02T12:05:00Z', 'failed'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'magic-done',           '2027-01-02T12:00:00Z', '2027-01-02T12:05:00Z', 'success');

-- ===========================================================================
-- 1-4. A caller who is not a platform admin, the person themselves included, then a caller
-- with no session.
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222"}';

select throws_ok(
  $sql$ select public.admin_list_machine_health('22222222-2222-2222-2222-222222222222') $sql$,
  'not a platform admin',
  'admin_list_machine_health rejects a non-admin'
);
select throws_ok(
  $sql$ select public.admin_list_user_skill_runs('22222222-2222-2222-2222-222222222222') $sql$,
  'not a platform admin',
  'admin_list_user_skill_runs rejects a non-admin'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{}';

select throws_ok(
  $sql$ select public.admin_list_machine_health('22222222-2222-2222-2222-222222222222') $sql$,
  'admin_list_machine_health requires an authenticated user',
  'admin_list_machine_health rejects a caller with no session'
);
select throws_ok(
  $sql$ select public.admin_list_user_skill_runs('22222222-2222-2222-2222-222222222222') $sql$,
  'admin_list_user_skill_runs requires an authenticated user',
  'admin_list_user_skill_runs rejects a caller with no session'
);

-- ===========================================================================
-- 5-8. The grants, read back as the owner.
-- ===========================================================================
reset role;

select ok(
  not has_function_privilege('anon', 'public.admin_list_machine_health(uuid)', 'execute'),
  'anon cannot execute admin_list_machine_health'
);
select ok(
  not has_function_privilege('anon', 'public.admin_list_user_skill_runs(uuid)', 'execute'),
  'anon cannot execute admin_list_user_skill_runs'
);
select ok(
  has_function_privilege('authenticated', 'public.admin_list_machine_health(uuid)', 'execute'),
  'authenticated can execute admin_list_machine_health'
);
select ok(
  has_function_privilege('authenticated', 'public.admin_list_user_skill_runs(uuid)', 'execute'),
  'authenticated can execute admin_list_user_skill_runs'
);

-- ===========================================================================
-- 9-17. As the platform admin.
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';

select results_eq(
  $sql$ select device_id from public.admin_list_machine_health('22222222-2222-2222-2222-222222222222') $sql$,
  $sql$ values ('mac-new'::text), ('mac-old'::text) $sql$,
  'every Mac of the person, the latest check first, and nobody else''s'
);
select is(
  (select report ->> 'appVersion' from public.admin_list_machine_health('22222222-2222-2222-2222-222222222222') where device_id = 'mac-old'),
  '0.155.0',
  'each row carries its own report'
);
select is(
  (select count(*) from public.admin_list_machine_health('11111111-1111-1111-1111-111111111111')),
  0::bigint,
  'an account with no report returns no rows, not an error'
);
select is(
  (select count(*) from public.admin_list_machine_health('44444444-4444-4444-4444-444444444444')),
  0::bigint,
  'a deleted account returns no report'
);

select results_eq(
  $sql$ select skill from public.admin_list_user_skill_runs('22222222-2222-2222-2222-222222222222') $sql$,
  $sql$ values ('magic-commit'::text), ('magic-pr'::text), ('magic-start'::text) $sql$,
  'one row per skill, and none of another person''s'
);
select is(
  (select outcome from public.admin_list_user_skill_runs('22222222-2222-2222-2222-222222222222') where skill = 'magic-pr'),
  'success',
  'the last run wins, folded from its plugin name'
);
select is(
  (select outcome from public.admin_list_user_skill_runs('22222222-2222-2222-2222-222222222222') where skill = 'magic-commit'),
  'failed',
  'a run with no organization counts'
);
select is(
  (select occurred_at from public.admin_list_user_skill_runs('22222222-2222-2222-2222-222222222222') where skill = 'magic-commit'),
  '2027-01-02T10:00:00Z'::timestamptz,
  'the date is that of the last run'
);
select ok(
  (select outcome is null and ended_at is null from public.admin_list_user_skill_runs('22222222-2222-2222-2222-222222222222') where skill = 'magic-start'),
  'an open run has no outcome and no end'
);

select * from finish();
rollback;
