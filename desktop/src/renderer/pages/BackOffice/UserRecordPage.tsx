import { useCallback, useState } from 'react'
import { Card, EmptyState, FactList, PageOutline, RailPage, RepoPageHeader, SectionHeader, type FactListRow } from '@ds/desktop'
import { AppWindow, Bot, Building2, CalendarDays, FolderGit2, Monitor, Settings2, UserRound } from '@ds/desktop/icons'
import { PROJECT_COLORS } from '@ds/desktop/palette'
import { SETTING_DEFAULTS, SETTING_GROUPS, type AdminSettingField, type AdminUserSettings } from '../../../admin/settingsCatalog'
import type { AdminAgent, AdminInstallation, AdminRepository, AdminUserOrg } from '../../../admin/types'
import { versionStanding } from '../../../admin/versions'
import { useLocale, useT } from '../../i18n'
import { ago, day, platform } from './format'
import { LoadError } from './LoadError'
import { SortedTable, type FactColumn } from './SortedTable'
import { useRecord } from './useRecord'

type Section = 'profile' | 'app' | 'repos' | 'agents' | 'settings'

/** One account: who it is, what it belongs to, what it runs and how it set the app up. */
export function UserRecordPage({ userId, reference, back, onOpenOrg }: {
  userId: string
  /** The version the machines are measured against. */
  reference: string | null
  back: { label: string; onClick: () => void }
  onOpenOrg: (orgId: string) => void
}) {
  const t = useT()
  const locale = useLocale()
  const [section, setSection] = useState<Section>('profile')
  const { record, error, reading, reload } = useRecord(useCallback(() => window.electronAPI.admin.user(userId), [userId]))
  const profile = record?.profile

  const installations = record?.installations ?? []
  // The machine used last is the one that says which version they are on.
  const running = installations.length > 0
    ? installations.reduce((latest, device) => (device.lastSeenAt > latest.lastSeenAt ? device : latest))
    : null
  const standing = running && reference ? versionStanding(running.appVersion, reference) : 'unknown'

  const orgColumns: FactColumn<AdminUserOrg>[] = [
    {
      id: 'name', label: t('backoffice.column.org'), width: 'minmax(0,2fr)', sortValue: (org) => org.name,
      cell: (org) => ({
        text: org.name, strong: true,
        ...(org.archivedAt ? { badges: [{ label: t('backoffice.org.archived'), tone: 'red' as const }] } : {}),
      }),
    },
    {
      id: 'role', label: t('backoffice.column.role'), width: '120px', sortValue: (org) => org.role,
      cell: (org) => ({ badges: [{ label: t(`role.${org.role}`), tone: org.role === 'admin' ? 'accent' : 'neutral' }] }),
    },
    {
      id: 'since', label: t('backoffice.column.memberSince'), width: '140px', align: 'right', first: 'desc', sortValue: (org) => org.createdAt,
      cell: (org) => ({ text: day(org.createdAt, locale) }),
    },
  ]
  const deviceColumns: FactColumn<AdminInstallation>[] = [
    {
      id: 'device', label: t('backoffice.column.device'), width: 'minmax(0,2fr)', sortValue: (device) => device.deviceName,
      cell: (device) => ({ text: device.deviceName ?? t('backoffice.device.unknown'), hint: platform(device), strong: true }),
    },
    {
      id: 'version', label: t('backoffice.column.version'), width: '120px', first: 'desc', sortValue: (device) => device.appVersion,
      cell: (device) => ({ text: device.appVersion, mono: true }),
    },
    {
      id: 'seen', label: t('backoffice.column.seen'), width: '140px', align: 'right', first: 'desc', sortValue: (device) => device.lastSeenAt,
      cell: (device) => ({ text: ago(device.lastSeenAt, locale) }),
    },
  ]
  const repoColumns: FactColumn<AdminRepository>[] = [
    { id: 'name', label: t('backoffice.column.repo'), width: 'minmax(0,2fr)', sortValue: (repo) => repo.name, cell: (repo) => ({ text: repo.name, strong: true }) },
    {
      id: 'owner', label: t('backoffice.column.owner'), width: 'minmax(0,1fr)', sortValue: (repo) => repo.orgName,
      cell: (repo) => ({ text: repo.orgName ?? t('settings.repos.scope.personal') }),
    },
    {
      id: 'path', label: t('backoffice.column.folder'), width: '96px', first: 'desc', sortValue: (repo) => repo.hasPath,
      cell: (repo) => ({ mark: { ok: repo.hasPath, label: t(repo.hasPath ? 'backoffice.repo.bound' : 'backoffice.repo.unbound') } }),
    },
  ]
  const agentColumns: FactColumn<AdminAgent>[] = [
    {
      id: 'name', label: t('backoffice.column.agent'), width: 'minmax(0,1.6fr)', sortValue: (agent) => agent.ticketId || agent.name,
      cell: (agent) => ({ text: agent.name, strong: true, ...(agent.ticketId ? { hint: agent.ticketId } : {}) }),
    },
    {
      id: 'repos', label: t('backoffice.repos'), width: 'minmax(0,1fr)', sortValue: (agent) => agent.repoNames[0],
      cell: (agent) => ({ text: agent.repoNames.join(', '), ...(agent.branchName ? { hint: agent.branchName } : {}) }),
    },
    {
      id: 'status', label: t('backoffice.column.status'), width: 'minmax(0,1fr)', sortValue: (agent) => agent.status,
      cell: (agent) => ({
        badges: [
          ...(agent.status ? [{ label: agent.status, tone: 'accent' as const }] : []),
          ...(agent.shared ? [{ label: t('backoffice.agent.shared') }] : []),
          ...(agent.archivedAt ? [{ label: t('backoffice.agent.archived') }] : []),
        ],
      }),
    },
    {
      id: 'created', label: t('backoffice.column.created'), width: '112px', align: 'right', first: 'desc', sortValue: (agent) => agent.createdAt,
      cell: (agent) => ({ text: day(agent.createdAt, locale) }),
    },
  ]

  return (
    <RailPage
      back={back}
      wide
      rail={(
        <PageOutline
          label={t('backoffice.account')}
          activeId={section}
          onSelect={(id) => setSection(id as Section)}
          entries={[
            { id: 'profile', label: t('backoffice.section.profile'), icon: UserRound },
            { id: 'app', label: t('backoffice.section.app'), icon: AppWindow },
            { id: 'repos', label: t('backoffice.repos'), icon: FolderGit2, ...(record ? { count: record.repositories.length } : {}) },
            { id: 'agents', label: t('backoffice.column.agents'), icon: Bot, ...(record ? { count: record.agents.length } : {}) },
            { id: 'settings', label: t('backoffice.section.settings'), icon: Settings2 },
          ]}
          className="-mx-2 !py-0"
        />
      )}
    >
      {error && <LoadError reason={error} onRetry={reload} busy={reading} />}
      {record && !profile && <EmptyState icon={UserRound} className="mt-16">{t('backoffice.account.gone')}</EmptyState>}
      {!record && !error && <EmptyState busy className="mt-16">{t('common.loading')}</EmptyState>}
      {record && profile && (
        <>
          <RepoPageHeader
            icon={UserRound}
            name={profile.email ?? profile.userId}
            color={PROJECT_COLORS[0]}
            path={profile.userId}
            facts={profile.createdAt ? [{ id: 'created', icon: CalendarDays, label: t('backoffice.signedUpOn', { date: day(profile.createdAt, locale) }) }] : []}
          />
          {section === 'profile' && (
            <>
              <Card>
                <FactList
                  rows={[
                    { id: 'name', label: t('backoffice.fact.name'), value: profile.name || t('backoffice.fact.noProfile') },
                    { id: 'role', label: t('backoffice.fact.role'), value: profile.role || '–' },
                    { id: 'signIn', label: t('backoffice.fact.lastSignIn'), value: ago(profile.lastSignInAt, locale) || '–' },
                  ]}
                />
              </Card>
              <SectionHeader icon={Building2} title={t('backoffice.orgs')} count={record.orgs.length} spacing="none" className="mt-3" />
              <SortedTable
                columns={orgColumns}
                rows={record.orgs}
                rowId={(org) => org.orgId}
                initialSort={{ key: 'name', direction: 'asc' }}
                empty={t('backoffice.account.noOrg')}
                onSelect={onOpenOrg}
              />
            </>
          )}
          {section === 'app' && (
            <>
              <Card>
                <FactList
                  rows={[
                    { id: 'version', label: t('backoffice.column.version'), value: running ? `v${running.appVersion}` : t('backoffice.version.neverLaunched') },
                    ...(running && reference
                      ? [{ id: 'standing', label: t('backoffice.fact.standing'), value: standing === 'behind' ? t('backoffice.version.behind', { version: reference }) : t('backoffice.version.current') }]
                      : []),
                  ]}
                />
              </Card>
              <SectionHeader icon={Monitor} title={t('backoffice.section.devices')} count={installations.length} spacing="none" className="mt-3" />
              <SortedTable
                columns={deviceColumns}
                rows={installations}
                rowId={(device) => device.deviceId}
                initialSort={{ key: 'seen', direction: 'desc' }}
                empty={t('backoffice.account.noDevice')}
              />
            </>
          )}
          {section === 'repos' && (
            <SortedTable columns={repoColumns} rows={record.repositories} rowId={(repo) => repo.id} initialSort={{ key: 'name', direction: 'asc' }} empty={t('backoffice.account.noRepo')} />
          )}
          {section === 'agents' && (
            <SortedTable columns={agentColumns} rows={record.agents} rowId={(agent) => agent.id} initialSort={{ key: 'created', direction: 'desc' }} empty={t('backoffice.account.noAgent')} />
          )}
          {section === 'settings' && <Settings settings={profile.settings} />}
        </>
      )}
    </RailPage>
  )
}

/**
 * Every setting, with the value IN FORCE: one nobody chose shows what the app does with it
 * and says so, which is the half a support question turns on.
 */
function Settings({ settings }: { settings: AdminUserSettings }) {
  const t = useT()
  const row = (field: AdminSettingField): FactListRow => {
    const chosen = settings[field]
    const value = chosen ?? SETTING_DEFAULTS[field]
    const said = typeof value === 'boolean' ? t(value ? 'backoffice.on' : 'backoffice.off') : String(value)
    return {
      id: field,
      label: t(`backoffice.setting.${field}`),
      value: chosen === null ? t('backoffice.byDefault', { value: said }) : said,
    }
  }
  return (
    <div className="gap-3 lg:columns-2">
      {SETTING_GROUPS.map((group) => (
        <Card key={group.id} className="mb-3 flex break-inside-avoid flex-col gap-3">
          <SectionHeader icon={Settings2} title={t(`backoffice.group.${group.id}`)} spacing="none" />
          <FactList rows={group.fields.map(row)} />
        </Card>
      ))}
    </div>
  )
}
