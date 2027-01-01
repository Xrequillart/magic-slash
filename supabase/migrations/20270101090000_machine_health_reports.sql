-- Migration: machine_health_reports, the last health report of each Mac (#415)
--
-- The app already checks most of what a diagnosis needs (are the tools there, is `gh` signed
-- in, do the MCP servers answer, are the skills installed) and those answers never left the
-- machine: the cloud only knew the version, the platform and the last launch
-- (`app_installations`). This table is where the app leaves the last set of answers.
--
-- ONE ROW PER (user, device), OVERWRITTEN IN PLACE. It is the current state of a machine, not
-- a history: no event table, nothing to purge. Keyed like `app_installations`, with the same
-- `device_id` (`computeDeviceId()`, desktop/src/main/app-installation.ts), so the two rows of
-- a machine join. No foreign key between them: both writes are best effort and independent,
-- and a report must not be refused because the other write failed.
--
-- WHAT IT HOLDS, AND WHAT IT NEVER DOES. The whitelist is a pure function,
-- `buildHealthReport` (desktop/src/main/setup/health-report.ts), and its test feeds it paths,
-- tokens and raw output to prove none gets through. So: tool ids and versions, booleans,
-- closed codes, skill names WE ship, repository ids. Never code, a prompt, a token, a file
-- path, a command's output, the GitHub account or the name of a skill or an MCP server of
-- the person's own.
--
-- `report` is jsonb and not columns because its shape follows the app's checks, which change
-- with its releases, and nothing here queries inside it. The two checks bound it: an object,
-- and a small one. They are sanity bounds, not a validation of the whitelist: the app caps its
-- lists so that a report always fits (health-report.test.ts holds it to this same number).
--
-- `checked_at` is when the setup check behind the report ran, on the machine's clock.
-- `updated_at` is when the row was written, on the server's. The app sends nothing while
-- nothing changes, so an old `checked_at` means "unchanged since", not "not checked since".
--
-- Account deletion needs nothing: `user_id` cascades from auth.users.

create table if not exists public.machine_health_reports (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  device_id text not null,
  report jsonb not null,
  checked_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (user_id, device_id),

  constraint machine_health_reports_device_id_check check (char_length(device_id) between 1 and 200),
  constraint machine_health_reports_report_object_check check (jsonb_typeof(report) = 'object'),
  -- Measured on the text, not with pg_column_size, which answers the COMPRESSED size.
  constraint machine_health_reports_report_size_check check (octet_length(report::text) <= 32768)
);

comment on table public.machine_health_reports is
  'The last health report of each machine of a user, overwritten in place: tools, connections, '
  'skills, repositories by id. Owner-only. Never holds code, a token, a path or raw output.';
comment on column public.machine_health_reports.device_id is
  'Same derived hash as app_installations.device_id.';
comment on column public.machine_health_reports.checked_at is
  'When the check behind this report ran. Not moved while the report stays the same.';

drop trigger if exists set_updated_at on public.machine_health_reports;
create trigger set_updated_at
  before update on public.machine_health_reports
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: strictly own rows, like app_installations.
-- ---------------------------------------------------------------------------
-- No org path, and no platform-admin path either: an admin will read through an `admin_*`
-- function with its own column list (#414), never through a policy, which would grant every
-- column forever.
alter table public.machine_health_reports enable row level security;

grant select, insert, update, delete on public.machine_health_reports to authenticated;

create policy machine_health_reports_select on public.machine_health_reports
  for select to authenticated
  using (user_id = auth.uid());

create policy machine_health_reports_insert on public.machine_health_reports
  for insert to authenticated
  with check (user_id = auth.uid());

create policy machine_health_reports_update on public.machine_health_reports
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy machine_health_reports_delete on public.machine_health_reports
  for delete to authenticated
  using (user_id = auth.uid());
