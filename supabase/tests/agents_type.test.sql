-- pgTAP: the kinds an agent may declare (20260822090000, widened by 20261216090000 and
-- 20261217090000), and
-- the default a user may choose, which stays narrower on purpose.

begin;
select plan(10);

insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'u1@example.com', now(), now());

insert into public.agents (id, owner_id, name)
values ('d0000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'agent');

select is(
  (select type from public.agents where id = 'd0000000-0000-0000-0000-00000000000a'),
  null, 'a type nobody declared stays NULL');

select lives_ok(
  $$update public.agents set type = 'coder' where id = 'd0000000-0000-0000-0000-00000000000a'$$,
  'coder is accepted');
select lives_ok(
  $$update public.agents set type = 'planner' where id = 'd0000000-0000-0000-0000-00000000000a'$$,
  'planner is accepted');
select lives_ok(
  $$update public.agents set type = 'reviewer' where id = 'd0000000-0000-0000-0000-00000000000a'$$,
  'reviewer is accepted');
select lives_ok(
  $$update public.agents set type = 'global' where id = 'd0000000-0000-0000-0000-00000000000a'$$,
  'global is accepted');
select throws_ok(
  $$update public.agents set type = 'reviewr' where id = 'd0000000-0000-0000-0000-00000000000a'$$,
  '23514', null, 'a kind nobody knows is refused');

insert into public.user_settings (user_id) values ('11111111-1111-1111-1111-111111111111')
  on conflict (user_id) do nothing;
select lives_ok(
  $$update public.user_settings set default_agent_type = 'planner' where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'planner may be the default');
select lives_ok(
  $$update public.user_settings set default_agent_type = 'reviewer' where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'reviewer may be the default');
select lives_ok(
  $$update public.user_settings set default_agent_type = 'global' where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'global may be the default');
select throws_ok(
  $$update public.user_settings set default_agent_type = 'reviewr' where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'a default nobody knows is refused');

select * from finish();
rollback;
