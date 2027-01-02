-- What the back-office needs to diagnose one person (#416): the health report of each of
-- their Macs, and the last run of each skill.
--
-- TWO FUNCTIONS, because these are two shapes of row and the convention of
-- 20260728090000_platform_admins.sql is that `returns table` IS the column allowlist. One
-- function returning jsonb would hide its columns from the reviewer, and from the sweep of
-- platform_admin.test.sql that checks what the admin functions may return.
--
-- No policy is added or widened: `machine_health_reports` stays own-rows-only, and only
-- these functions, which check is_platform_admin() themselves, read across accounts.

-- ---------------------------------------------------------------------------
-- The reports
-- ---------------------------------------------------------------------------
-- Not joined to `app_installations`: the two are written independently, so either row can
-- exist without the other, and the reader has to see both cases.
create or replace function public.admin_list_machine_health(p_user_id uuid)
returns table (
  user_id    uuid,
  device_id  text,
  report     jsonb,
  checked_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'admin_list_machine_health requires an authenticated user';
  end if;

  if not public.is_platform_admin() then
    raise exception 'not a platform admin';
  end if;

  return query
    select h.user_id, h.device_id, h.report, h.checked_at
    from public.machine_health_reports h
    join auth.users u on u.id = h.user_id
    where h.user_id = p_user_id
      and u.deleted_at is null
    order by h.checked_at desc, h.device_id asc;
end;
$$;

revoke execute on function public.admin_list_machine_health(uuid) from public, anon;
grant execute on function public.admin_list_machine_health(uuid) to authenticated;

comment on function public.admin_list_machine_health(uuid) is
  'Platform back-office: the health report of each Mac of one person. '
  'Gated on is_platform_admin(); read-only.';

-- ---------------------------------------------------------------------------
-- The last run of each skill
-- ---------------------------------------------------------------------------
-- By person and not by organization: a run with no org_id (a personal repository, a session
-- the app did not spawn) is theirs all the same. A run carries no machine, so neither does
-- this. `outcome` is null for a run still open or closed without one, which the caller
-- must not read as a success.
create or replace function public.admin_list_user_skill_runs(p_user_id uuid)
returns table (
  skill       text,
  occurred_at timestamptz,
  ended_at    timestamptz,
  outcome     text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'admin_list_user_skill_runs requires an authenticated user';
  end if;

  if not public.is_platform_admin() then
    raise exception 'not a platform admin';
  end if;

  -- Every column is qualified: a bare `skill` or `occurred_at` is ambiguous with this
  -- function's own OUT parameters, and only at run time.
  return query
    select distinct on (regexp_replace(si.skill, '^.*:', ''))
      regexp_replace(si.skill, '^.*:', ''),
      si.occurred_at,
      si.ended_at,
      si.outcome
    from public.skill_invocations si
    join auth.users u on u.id = si.user_id
    where si.user_id = p_user_id
      and u.deleted_at is null
    order by regexp_replace(si.skill, '^.*:', ''), si.occurred_at desc, si.created_at desc;
end;
$$;

revoke execute on function public.admin_list_user_skill_runs(uuid) from public, anon;
grant execute on function public.admin_list_user_skill_runs(uuid) to authenticated;

comment on function public.admin_list_user_skill_runs(uuid) is
  'Platform back-office: the last run of each skill for one person, whatever the '
  'organization. Gated on is_platform_admin(); read-only.';
