import { useCallback, useEffect, useRef, useState } from 'react'
import { BarList, FilterBar, SectionHeader, TabStrip } from '@ds/desktop'
import { Building2, ChartColumn, Clock, Cpu, Monitor, RotateCcw, TriangleAlert, Users } from '@ds/desktop/icons'
import { bucketByVersion, countBy, outdatedInstallations, QUIET_DAYS, quietInstallations, UNKNOWN_VALUE } from '../../../admin/rollups'
import { filterRows } from '../../../admin/table'
import type { AdminInstallation, AdminOrg, AdminOverview, AdminUser } from '../../../admin/types'
import { compareVersions, highestVersion, versionStanding } from '../../../admin/versions'
import { SweepPane } from '../../components/SweepPane'
import { useUpdateCheck } from '../../hooks/useUpdateCheck'
import { useLocale, useT } from '../../i18n'
import { ago, day, platform, reason } from './format'
import { LoadError } from './LoadError'
import { OrgRecordPage } from './OrgRecordPage'
import { SortedTable, type FactColumn } from './SortedTable'
import { UserRecordPage } from './UserRecordPage'

type Tab = 'users' | 'orgs' | 'stats'
type Stop = { kind: 'user' | 'org'; id: string }

/** The list is the way in, a record is one step deeper, and one opened from it one more. */
const depthOf = (pageKey: string) => Number(pageKey.split(':')[0])
const alwaysSideways = () => true

/**
 * THE BACK-OFFICE: who uses Magic Slash, in which organizations, on which version. Shown to
 * a platform admin's account only (`usePlatformAdmin`), and read through functions that
 * check it again.
 *
 * Accounts and organizations link to each other, so the way back is a TRAIL: an account
 * opened from an organization returns to that organization, not to the list.
 */
export function BackOfficePage() {
  const t = useT()
  const paneRef = useRef<HTMLDivElement>(null)
  const [overview, setOverview] = useState<AdminOverview>()
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(true)
  const [tab, setTab] = useState<Tab>('users')
  const [query, setQuery] = useState('')
  const [trail, setTrail] = useState<Stop[]>([])
  const { version } = useUpdateCheck()

  const refresh = useCallback(async () => {
    setReading(true)
    try {
      setOverview(await window.electronAPI.admin.overview())
      setError(null)
    } catch (cause) {
      setError(reason(cause))
    } finally {
      setReading(false)
    }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const stop = trail.at(-1)
  const pageKey = `${trail.length}:${stop ? `${stop.kind}:${stop.id}` : 'list'}`
  useEffect(() => { paneRef.current?.scrollTo({ top: 0 }) }, [pageKey])

  // What "up to date" is measured against: this app, or a machine ahead of it. The fleet
  // alone would call itself up to date the day after a release nobody has installed.
  const fleetTop = highestVersion(overview?.installations ?? [])
  const reference = version && (!fleetTop || compareVersions(version, fleetTop) > 0) ? version : fleetTop

  const open = (kind: Stop['kind']) => (id: string) => setTrail((stops) => [...stops, { kind, id }])
  const back = { label: t('common.back'), onClick: () => setTrail((stops) => stops.slice(0, -1)) }

  return (
    // A SIZE CONTAINER while a record is open: `RailPage` reads this pane's height.
    <div ref={paneRef} className={`h-full overflow-y-auto ${stop ? '[container-type:size]' : ''}`}>
      <SweepPane pageKey={pageKey} order={depthOf} horizontal={alwaysSideways} scrollRef={paneRef} className="w-full">
        {stop?.kind === 'user' && (
          <UserRecordPage userId={stop.id} reference={reference} back={back} onOpenOrg={open('org')} />
        )}
        {stop?.kind === 'org' && (
          <OrgRecordPage
            orgId={stop.id}
            org={overview?.orgs.find((org) => org.orgId === stop.id)}
            back={back}
            onOpenUser={open('user')}
            onChanged={refresh}
          />
        )}
        {!stop && (
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 p-6">
            <TabStrip
              ariaLabel={t('backoffice.tabs.aria')}
              activeKey={tab}
              onSelect={(key) => { setTab(key as Tab); setQuery('') }}
              items={[
                { key: 'users', label: t('backoffice.users'), icon: Users, ...(overview ? { count: overview.users.length } : {}) },
                { key: 'orgs', label: t('backoffice.orgs'), icon: Building2, ...(overview ? { count: overview.orgs.length } : {}) },
                { key: 'stats', label: t('backoffice.stats'), icon: ChartColumn },
              ]}
              className="self-start"
            />
            {error && <LoadError reason={error} onRetry={refresh} busy={reading} />}
            {(!error || overview) && (
              <>
                {tab !== 'stats' && (
                  <FilterBar
                    size="lg"
                    paneRef={paneRef}
                    search={{
                      value: query,
                      onChange: setQuery,
                      placeholder: t(tab === 'users' ? 'backoffice.users.search' : 'backoffice.orgs.search'),
                      clearLabel: t('settings.repos.filter.clearSearch'),
                    }}
                    className="-mx-6 px-6"
                  />
                )}
                {tab === 'users' && <UserList users={overview?.users} query={query} reference={reference} onOpen={open('user')} />}
                {tab === 'orgs' && <OrgList orgs={overview?.orgs} query={query} onOpen={open('org')} />}
                {tab === 'stats' && (
                  <Fleet installations={overview?.installations} reference={reference} onRefresh={refresh} reading={reading} onOpen={open('user')} />
                )}
              </>
            )}
          </div>
        )}
      </SweepPane>
    </div>
  )
}

function UserList({ users, query, reference, onOpen }: {
  users: AdminUser[] | undefined
  query: string
  reference: string | null
  onOpen: (id: string) => void
}) {
  const t = useT()
  const locale = useLocale()
  const columns: FactColumn<AdminUser>[] = [
    {
      id: 'account', label: t('backoffice.column.account'), width: 'minmax(0,2fr)',
      sortValue: (user) => user.email,
      cell: (user) => ({ text: user.email ?? user.userId, strong: true, ...(user.name ? { hint: user.name } : {}) }),
    },
    {
      id: 'orgs', label: t('backoffice.orgs'), width: 'minmax(0,1.2fr)',
      sortValue: (user) => user.orgNames[0],
      cell: (user) => ({ text: user.orgNames.join(', ') }),
    },
    {
      id: 'version', label: t('backoffice.column.version'), width: '104px',
      sortValue: (user) => user.latestAppVersion,
      cell: (user) => user.latestAppVersion
        ? { badges: [{ label: user.latestAppVersion, tone: reference && versionStanding(user.latestAppVersion, reference) === 'behind' ? 'orange' : 'green' }] }
        : { text: t('backoffice.version.never') },
    },
    {
      id: 'agents', label: t('backoffice.column.agents'), width: '72px', align: 'right', first: 'desc',
      sortValue: (user) => user.agentCount,
      cell: (user) => ({ text: String(user.agentCount) }),
    },
    {
      id: 'seen', label: t('backoffice.column.seen'), width: '120px', align: 'right', first: 'desc',
      sortValue: (user) => user.latestLastSeenAt,
      cell: (user) => ({ text: ago(user.latestLastSeenAt, locale) }),
    },
    {
      id: 'created', label: t('backoffice.column.signedUp'), width: '112px', align: 'right', first: 'desc',
      sortValue: (user) => user.createdAt,
      cell: (user) => ({ text: day(user.createdAt, locale) }),
    },
  ]
  return (
    <SortedTable
      columns={columns}
      rows={users && filterRows(users, query, (user) => [user.email, user.name, user.latestAppVersion, ...user.orgNames])}
      rowId={(user) => user.userId}
      initialSort={{ key: 'created', direction: 'desc' }}
      empty={t(query ? 'backoffice.users.noMatch' : 'backoffice.users.empty')}
      onSelect={onOpen}
    />
  )
}

function OrgList({ orgs, query, onOpen }: { orgs: AdminOrg[] | undefined; query: string; onOpen: (id: string) => void }) {
  const t = useT()
  const locale = useLocale()
  const count = (id: string, label: string, value: (org: AdminOrg) => number): FactColumn<AdminOrg> => ({
    id, label, width: '92px', align: 'right', first: 'desc', sortValue: value, cell: (org) => ({ text: String(value(org)) }),
  })
  const columns: FactColumn<AdminOrg>[] = [
    {
      id: 'name', label: t('backoffice.column.org'), width: 'minmax(0,2fr)',
      sortValue: (org) => org.name,
      cell: (org) => ({
        text: org.name, strong: true,
        ...(org.createdByEmail ? { hint: org.createdByEmail } : {}),
        ...(org.archivedAt ? { badges: [{ label: t('backoffice.org.archived'), tone: 'red' as const }] } : {}),
      }),
    },
    count('members', t('backoffice.org.members'), (org) => org.memberCount),
    count('repos', t('backoffice.repos'), (org) => org.repoCount),
    count('agents', t('backoffice.column.agents'), (org) => org.agentCount),
    count('invitations', t('backoffice.column.pending'), (org) => org.pendingInvitationCount),
    {
      id: 'created', label: t('backoffice.column.created'), width: '112px', align: 'right', first: 'desc',
      sortValue: (org) => org.createdAt,
      cell: (org) => ({ text: day(org.createdAt, locale) }),
    },
  ]
  return (
    <SortedTable
      columns={columns}
      rows={orgs && filterRows(orgs, query, (org) => [org.name, org.createdByEmail])}
      rowId={(org) => org.orgId}
      initialSort={{ key: 'created', direction: 'desc' }}
      empty={t(query ? 'backoffice.orgs.noMatch' : 'backoffice.orgs.empty')}
      onSelect={onOpen}
    />
  )
}

/** Which versions run, and which machines fell behind or went quiet. */
function Fleet({ installations, reference, onRefresh, reading, onOpen }: {
  installations: AdminInstallation[] | undefined
  reference: string | null
  onRefresh: () => void
  reading: boolean
  onOpen: (userId: string) => void
}) {
  const t = useT()
  const locale = useLocale()
  const fleet = installations ?? []
  const outdated = installations && outdatedInstallations(fleet, reference)
  const quiet = installations && quietInstallations(fleet, Date.now())
  const none = t(installations ? 'backoffice.stats.empty' : 'common.loading')
  const named = (value: string) => (value === UNKNOWN_VALUE ? t('backoffice.unknown') : value === 'darwin' ? 'macOS' : value)

  const columns: FactColumn<AdminInstallation>[] = [
    {
      id: 'device', label: t('backoffice.column.device'), width: 'minmax(0,1.4fr)',
      sortValue: (device) => device.deviceName,
      cell: (device) => ({ text: device.deviceName ?? t('backoffice.device.unknown'), hint: platform(device), strong: true }),
    },
    {
      id: 'account', label: t('backoffice.column.account'), width: 'minmax(0,1.4fr)',
      sortValue: (device) => device.email,
      cell: (device) => ({ text: device.email ?? device.userId }),
    },
    {
      id: 'version', label: t('backoffice.column.version'), width: '104px', first: 'desc',
      sortValue: (device) => device.appVersion,
      cell: (device) => ({ text: device.appVersion, mono: true }),
    },
    {
      id: 'seen', label: t('backoffice.column.seen'), width: '140px', align: 'right', first: 'desc',
      sortValue: (device) => device.lastSeenAt,
      cell: (device) => ({ text: ago(device.lastSeenAt, locale) }),
    },
  ]
  // One account may own several of the machines listed, so a row's id is both.
  const devices = (rows: AdminInstallation[] | undefined, empty: string) => (
    <SortedTable
      columns={columns}
      rows={rows}
      rowId={(device) => `${device.userId}/${device.deviceId}`}
      initialSort={{ key: 'seen', direction: 'desc' }}
      empty={empty}
      onSelect={(id) => onOpen(id.split('/')[0])}
    />
  )

  return (
    <div className="flex flex-col gap-8 pt-2">
      <section className="flex flex-col gap-3">
        <SectionHeader
          icon={ChartColumn}
          title={t('backoffice.stats.versions')}
          {...(installations ? { count: t(fleet.length > 1 ? 'backoffice.devices.other' : 'backoffice.devices.one', { count: fleet.length }) } : {})}
          actions={[{ id: 'refresh', label: t('backoffice.refresh'), icon: RotateCcw, busy: reading, onClick: onRefresh }]}
          spacing="none"
        />
        <BarList
          rows={bucketByVersion(fleet).map(({ version, count }) => ({
            id: version, label: version, count, mono: true,
            tone: reference && compareVersions(version, reference) < 0 ? 'accent' : 'success',
          }))}
          empty={none}
        />
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <SectionHeader icon={Monitor} title={t('backoffice.stats.platforms')} spacing="none" />
          <BarList rows={countBy(fleet, 'platform').map(({ value, count }) => ({ id: value, label: named(value), count }))} empty={none} />
        </section>
        <section className="flex flex-col gap-3">
          <SectionHeader icon={Cpu} title={t('backoffice.stats.architectures')} spacing="none" />
          <BarList rows={countBy(fleet, 'arch').map(({ value, count }) => ({ id: value, label: named(value), count }))} empty={none} />
        </section>
      </div>
      <section className="flex flex-col gap-3">
        <SectionHeader
          icon={TriangleAlert}
          title={t('backoffice.stats.outdated')}
          {...(outdated ? { count: outdated.length } : {})}
          {...(reference ? { hint: t('backoffice.stats.outdatedHint', { version: reference }) } : {})}
          spacing="none"
        />
        {devices(outdated, t('backoffice.stats.noOutdated'))}
      </section>
      <section className="flex flex-col gap-3">
        <SectionHeader
          icon={Clock}
          title={t('backoffice.stats.quiet')}
          {...(quiet ? { count: quiet.length } : {})}
          hint={t('backoffice.stats.quietHint', { days: QUIET_DAYS })}
          spacing="none"
        />
        {devices(quiet, t('backoffice.stats.noQuiet'))}
      </section>
    </div>
  )
}
