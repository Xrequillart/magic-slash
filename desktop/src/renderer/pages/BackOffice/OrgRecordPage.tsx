import { useCallback, useState } from 'react'
import {
  Banner, Card, ConfirmDialog, EmptyState, FactList, PageOutline, RailPage, RepoPageHeader, SectionHeader, StatTiles,
  type StatusTone,
} from '@ds/desktop'
import { Archive, ArchiveRestore, Building2, CalendarDays, ChartColumn, Mail, ShieldMinus, ShieldPlus, Users, X } from '@ds/desktop/icons'
import { PROJECT_COLORS } from '@ds/desktop/palette'
import type { AdminOrg, AdminOrgInvitation, AdminOrgMember } from '../../../admin/types'
import type { InvitationStatus } from '../../../types'
import { showToast } from '../../components/Toast'
import { useDialog } from '../../hooks/useDialog'
import { useLocale, useT } from '../../i18n'
import { TRACKED_SKILLS } from '../../utils/trackedSkills'
import { day, reason } from './format'
import { LoadError } from './LoadError'
import { SortedTable, type FactColumn } from './SortedTable'
import { useRecord } from './useRecord'

type Section = 'overview' | 'members' | 'invitations'

/** A write waiting for its yes: the words of the question, and what to do on it. */
interface Pending {
  title: string
  body: string
  confirm: string
  danger: boolean
  done: string
  run: () => Promise<void>
}

const INVITATION_TONES: Record<InvitationStatus, StatusTone> = {
  pending: 'yellow', accepted: 'green', expired: 'neutral', revoked: 'red',
}

/** One organization: how big it is, whether it is used, who is in it and who was invited. */
export function OrgRecordPage({ orgId, org, back, onOpenUser, onChanged }: {
  orgId: string
  /** Its line of the list, which holds the counts. Undefined while the list is being read. */
  org: AdminOrg | undefined
  back: { label: string; onClick: () => void }
  onOpenUser: (userId: string) => void
  /** Something was written: the list's counts are out of date. */
  onChanged: () => Promise<void>
}) {
  const t = useT()
  const locale = useLocale()
  const [section, setSection] = useState<Section>('overview')
  const { record, error, reading, reload } = useRecord(useCallback(() => window.electronAPI.admin.org(orgId), [orgId]))
  const [pending, setPending] = useState<Pending | null>(null)
  const [asking, setAsking] = useState(false)
  const [writing, setWriting] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const dialog = useDialog(asking, () => { if (!writing) setAsking(false) })

  const ask = (question: Pending) => {
    setRefused(null)
    setPending(question)
    setAsking(true)
  }
  const confirm = async () => {
    if (!pending || writing) return
    setWriting(true)
    try {
      await pending.run()
      showToast(pending.done)
      await Promise.all([reload(), onChanged()])
    } catch (cause) {
      // The database's own words: "cannot demote the last admin" is the whole answer.
      setRefused(reason(cause))
    } finally {
      setWriting(false)
      setAsking(false)
    }
  }

  const askRole = (member: AdminOrgMember) => {
    const promote = member.role !== 'admin'
    const name = member.email ?? member.userId
    ask({
      title: t(promote ? 'backoffice.promote.title' : 'backoffice.demote.title', { name }),
      body: t(promote ? 'backoffice.promote.body' : 'backoffice.demote.body'),
      confirm: t(promote ? 'backoffice.promote' : 'backoffice.demote'),
      danger: !promote,
      done: t('backoffice.roleChanged'),
      run: () => window.electronAPI.admin.setRole(orgId, member.userId, promote ? 'admin' : 'user'),
    })
  }
  const askRevoke = (invitation: AdminOrgInvitation) => ask({
    title: t('backoffice.revoke.title', { name: invitation.email }),
    body: t('backoffice.revoke.body'),
    confirm: t('backoffice.revoke'),
    danger: true,
    done: t('backoffice.revoked'),
    run: () => window.electronAPI.admin.revokeInvitation(invitation.id),
  })
  const askArchive = (target: AdminOrg) => {
    const archive = !target.archivedAt
    ask({
      title: t(archive ? 'backoffice.archive.title' : 'backoffice.restore.title', { name: target.name }),
      body: t(archive ? 'backoffice.archive.body' : 'backoffice.restore.body'),
      confirm: t(archive ? 'backoffice.archive' : 'backoffice.restore'),
      danger: archive,
      done: t(archive ? 'backoffice.archived' : 'backoffice.restored'),
      run: () => window.electronAPI.admin.setOrgArchived(target.orgId, archive),
    })
  }

  const memberColumns: FactColumn<AdminOrgMember>[] = [
    {
      id: 'account', label: t('backoffice.column.account'), width: 'minmax(0,2fr)', sortValue: (member) => member.email,
      cell: (member) => ({ text: member.email ?? member.userId, strong: true, ...(member.name ? { hint: member.name } : {}) }),
    },
    {
      id: 'role', label: t('backoffice.column.role'), width: '104px', sortValue: (member) => member.role,
      cell: (member) => ({ badges: [{ label: t(`role.${member.role}`), tone: member.role === 'admin' ? 'accent' : 'neutral' }] }),
    },
    {
      id: 'since', label: t('backoffice.column.memberSince'), width: '132px', align: 'right', first: 'desc', sortValue: (member) => member.createdAt,
      cell: (member) => ({ text: day(member.createdAt, locale) }),
    },
    {
      id: 'actions', label: '', width: '136px', align: 'right',
      cell: (member) => ({
        action: member.role === 'admin'
          ? { label: t('backoffice.demote'), icon: ShieldMinus, onClick: () => askRole(member) }
          : { label: t('backoffice.promote'), icon: ShieldPlus, onClick: () => askRole(member) },
      }),
    },
  ]
  const invitationColumns: FactColumn<AdminOrgInvitation>[] = [
    {
      id: 'email', label: t('backoffice.column.invited'), width: 'minmax(0,2fr)', sortValue: (invitation) => invitation.email,
      cell: (invitation) => ({
        text: invitation.email, strong: true,
        ...(invitation.invitedByEmail ? { hint: t('backoffice.invitedBy', { name: invitation.invitedByEmail }) } : {}),
      }),
    },
    {
      id: 'role', label: t('backoffice.column.role'), width: '92px', sortValue: (invitation) => invitation.role,
      cell: (invitation) => ({ text: t(`role.${invitation.role}`) }),
    },
    {
      id: 'status', label: t('backoffice.column.status'), width: '104px', sortValue: (invitation) => invitation.status,
      cell: (invitation) => ({ badges: [{ label: t(`backoffice.invitation.${invitation.status}`), tone: INVITATION_TONES[invitation.status] }] }),
    },
    {
      id: 'sent', label: t('backoffice.column.sent'), width: '112px', align: 'right', first: 'desc', sortValue: (invitation) => invitation.createdAt,
      cell: (invitation) => ({ text: day(invitation.createdAt, locale) }),
    },
    {
      id: 'actions', label: '', width: '124px', align: 'right',
      // Only a pending one can still be taken back. The blank keeps the dash away.
      cell: (invitation) => invitation.status === 'pending'
        ? { action: { label: t('backoffice.revoke'), icon: X, tone: 'danger', onClick: () => askRevoke(invitation) } }
        : { text: ' ' },
    },
  ]

  const skills = record?.skills ?? {}
  const runs = TRACKED_SKILLS.reduce((sum, { skill }) => sum + (skills[skill] ?? 0), 0)

  return (
    <RailPage
      back={back}
      wide
      rail={(
        <PageOutline
          label={t('backoffice.column.org')}
          activeId={section}
          onSelect={(id) => setSection(id as Section)}
          entries={[
            { id: 'overview', label: t('backoffice.section.overview'), icon: Building2 },
            { id: 'members', label: t('backoffice.org.members'), icon: Users, ...(record ? { count: record.members.length } : {}) },
            { id: 'invitations', label: t('backoffice.section.invitations'), icon: Mail, ...(record ? { count: record.invitations.length } : {}) },
          ]}
          className="-mx-2 !py-0"
        />
      )}
    >
      {error && <LoadError reason={error} onRetry={reload} busy={reading} />}
      {(!org || !record) && !error && <EmptyState busy className="mt-16">{t('common.loading')}</EmptyState>}
      {org && record && (
        <>
          <RepoPageHeader
            icon={Building2}
            name={org.name}
            color={PROJECT_COLORS[0]}
            path={org.orgId}
            facts={org.createdAt ? [{ id: 'created', icon: CalendarDays, label: t('backoffice.createdOn', { date: day(org.createdAt, locale) }) }] : []}
          />
          {refused && <Banner variant="danger" hint={refused}>{t('backoffice.refused')}</Banner>}
          {org.archivedAt && (
            <Banner variant="warning" icon={Archive} hint={t('backoffice.org.archivedHint')}>
              {t('backoffice.org.archivedOn', { date: day(org.archivedAt, locale) })}
            </Banner>
          )}
          {record.members.length > 0 && !record.members.some((member) => member.role === 'admin') && (
            <Banner variant="danger" hint={t('backoffice.org.noAdminHint')}>{t('backoffice.org.noAdmin')}</Banner>
          )}
          {section === 'overview' && (
            <>
              <StatTiles
                tiles={[
                  { id: 'members', label: t('backoffice.org.members'), value: org.memberCount },
                  { id: 'admins', label: t('backoffice.org.admins'), value: org.adminCount },
                  { id: 'repos', label: t('backoffice.repos'), value: org.repoCount },
                  { id: 'agents', label: t('backoffice.column.agents'), value: org.agentCount },
                  { id: 'pending', label: t('backoffice.org.pendingInvitations'), value: org.pendingInvitationCount },
                ]}
              />
              <Card>
                <FactList rows={[{ id: 'creator', label: t('backoffice.org.creator'), value: org.createdByEmail ?? t('backoffice.org.creatorGone') }]} />
              </Card>
              <SectionHeader
                icon={ChartColumn}
                title={t('backoffice.org.skills')}
                count={runs}
                hint={t(runs === 0 ? 'backoffice.org.noSkills' : 'backoffice.org.skillsHint')}
                spacing="none"
                className="mt-3"
              />
              <StatTiles tiles={TRACKED_SKILLS.map(({ skill, label }) => ({ id: skill, label, value: skills[skill] ?? 0 }))} />
              <SectionHeader
                icon={org.archivedAt ? ArchiveRestore : Archive}
                title={t(org.archivedAt ? 'backoffice.restore' : 'backoffice.archive')}
                hint={t(org.archivedAt ? 'backoffice.restore.body' : 'backoffice.archive.body')}
                actions={[{ id: 'archive', label: t(org.archivedAt ? 'backoffice.restore' : 'backoffice.archive'), icon: org.archivedAt ? ArchiveRestore : Archive, onClick: () => askArchive(org) }]}
                spacing="none"
                className="mt-3"
              />
            </>
          )}
          {section === 'members' && (
            <SortedTable
              columns={memberColumns}
              rows={record.members}
              rowId={(member) => member.userId}
              initialSort={{ key: 'role', direction: 'asc' }}
              empty={t('backoffice.org.noMember')}
              onSelect={onOpenUser}
            />
          )}
          {section === 'invitations' && (
            <SortedTable
              columns={invitationColumns}
              rows={record.invitations}
              rowId={(invitation) => invitation.id}
              initialSort={{ key: 'sent', direction: 'desc' }}
              empty={t('backoffice.org.noInvitation')}
            />
          )}
        </>
      )}
      {dialog.mounted && pending && (
        <ConfirmDialog
          tone={pending.danger ? 'danger' : 'warning'}
          title={pending.title}
          body={pending.body}
          confirmLabel={pending.confirm}
          cancelLabel={t('common.cancel')}
          busy={writing}
          onConfirm={() => { void confirm() }}
          onCancel={() => { if (!writing) setAsking(false) }}
          {...dialog.motion}
        />
      )}
    </RailPage>
  )
}
