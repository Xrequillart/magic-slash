-- pgTAP: machine_health_reports is strictly the owner's, row by row.
--
-- Covers 20270101090000_machine_health_reports.sql. The assertions that matter most are
-- #7-11: an org ADMIN reads nothing of a member's machine, cannot file a report in their
-- name, and cannot change, delete or take over theirs. The stranger is an admin of the same
-- org on purpose: that is the strongest role a policy could have opened by mistake.
--
-- Harness: see plan_comments.test.sql. Not run by CI (no pgTAP there): replay by hand
-- before touching these policies.

begin;
select plan(15);

-- u1 owns the machine under test; u2 is the admin of the org they share; u3 is in no org, so
-- that deleting their account runs into none of the org guards.
insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'u1@example.com', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'u2@example.com', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'u3@example.com', now(), now());

insert into public.organizations (id, name, created_by)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Org A', '11111111-1111-1111-1111-111111111111');

insert into public.memberships (org_id, user_id, role)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'user'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'admin');

-- 1. RLS is on: without it every policy below would be decoration.
select is(
  (select relrowsecurity from pg_class where oid = 'public.machine_health_reports'::regclass),
  true,
  'machine_health_reports has row level security enabled'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';

-- 2-3. The app's upsert, twice: the second launch overwrites the row instead of adding one.
select lives_ok(
  $sql$ insert into public.machine_health_reports (user_id, device_id, report, checked_at)
        values ('11111111-1111-1111-1111-111111111111', 'device-u1', '{"appVersion":"1.0.0"}', now())
        on conflict (user_id, device_id) do update
          set report = excluded.report, checked_at = excluded.checked_at $sql$,
  'the owner may file the report of their machine'
);
insert into public.machine_health_reports (user_id, device_id, report, checked_at)
values ('11111111-1111-1111-1111-111111111111', 'device-u1', '{"appVersion":"1.0.1"}', now())
on conflict (user_id, device_id) do update
  set report = excluded.report, checked_at = excluded.checked_at;
select results_eq(
  $sql$ select report ->> 'appVersion' from public.machine_health_reports $sql$,
  $sql$ values ('1.0.1'::text) $sql$,
  'a second report of the same machine overwrites the first'
);

-- 4-6. The bounds: a list, a bare string, and something too large to be a report.
select throws_ok(
  $sql$ update public.machine_health_reports set report = '[]' where device_id = 'device-u1' $sql$,
  '23514',
  null,
  'a report that is a list is rejected'
);
select throws_ok(
  $sql$ update public.machine_health_reports set report = '"raw output"' where device_id = 'device-u1' $sql$,
  '23514',
  null,
  'a report that is a string is rejected'
);
-- repeat() compresses to almost nothing, so this also proves the check reads the real size.
select throws_ok(
  $sql$ update public.machine_health_reports
        set report = jsonb_build_object('x', repeat('a', 32768)) where device_id = 'device-u1' $sql$,
  '23514',
  null,
  'an oversized report is rejected, however well it compresses'
);

-- 7. *** An admin of the same org sees nothing of it. ***
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222"}';
select is(
  (select count(*)::int from public.machine_health_reports),
  0,
  'an org admin cannot see a member''s report'
);

-- 8. *** ...cannot file one in the owner's name... ***
select throws_ok(
  $sql$ insert into public.machine_health_reports (user_id, device_id, report, checked_at)
        values ('11111111-1111-1111-1111-111111111111', 'forged', '{}', now()) $sql$,
  '42501',
  null,
  'nobody can file a report for someone else'
);

-- 9-10. *** ...cannot rewrite it, nor delete it. ***
update public.machine_health_reports set report = '{"appVersion":"6.6.6"}' where device_id = 'device-u1';
delete from public.machine_health_reports where device_id = 'device-u1';
reset role;
select is(
  (select report ->> 'appVersion' from public.machine_health_reports where device_id = 'device-u1'),
  '1.0.1',
  'nobody can rewrite someone else''s report'
);
select is(
  (select count(*)::int from public.machine_health_reports where user_id = '11111111-1111-1111-1111-111111111111'),
  1,
  'nobody can delete someone else''s report'
);

-- 11. *** Nor hand them a row by rewriting user_id on one of their own. ***
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222"}';
insert into public.machine_health_reports (device_id, report, checked_at)
values ('device-u2', '{"appVersion":"1.0.1"}', now());
select throws_ok(
  $sql$ update public.machine_health_reports set user_id = '11111111-1111-1111-1111-111111111111'
        where device_id = 'device-u2' $sql$,
  '42501',
  null,
  'a user cannot hand their row to someone else'
);

-- 12. They see their own row, and only that.
select results_eq(
  $sql$ select device_id from public.machine_health_reports $sql$,
  $sql$ values ('device-u2'::text) $sql$,
  'a user sees their own report and only that'
);

-- 13. Signed out: no grant, no row.
reset role;
set local role anon;
set local request.jwt.claims = '{}';
select is_empty(
  $sql$ select 1 from public.machine_health_reports $sql$,
  'a signed-out caller sees nothing'
);

-- 14. The owner may delete theirs.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
delete from public.machine_health_reports where device_id = 'device-u1';
reset role;
select is(
  (select count(*)::int from public.machine_health_reports where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'the owner may delete their report'
);

-- 15. Deleting the account takes its reports with it.
insert into public.machine_health_reports (user_id, device_id, report, checked_at)
values ('33333333-3333-3333-3333-333333333333', 'device-u3', '{}', now());
delete from auth.users where id = '33333333-3333-3333-3333-333333333333';
select is(
  (select count(*)::int from public.machine_health_reports where device_id = 'device-u3'),
  0,
  'an account deletion cascades to its reports'
);

select * from finish();
rollback;
