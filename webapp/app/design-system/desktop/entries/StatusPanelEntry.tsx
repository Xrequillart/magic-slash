'use client'

import { useState } from 'react'
import { StatusPanel, type StatusPanelGroup } from '@ds/desktop'
import { Download } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const noop = () => undefined

const PROPS: PropRow[] = [
  { name: 'open · onClose · top', type: 'boolean · () => void · number', required: true, description: 'ControlCenter’s own: down or up, Escape and a click off the controls close it, and the app passes TITLE_BAR_HEIGHT so the sheet starts under the bar and the button that opened it can put it away.' },
  { name: 'title', type: 'string', required: true, description: 'What the sheet is, as the verdict’s title and the sheet’s accessible name. Translated.' },
  { name: 'state', type: "'healthy' | 'degraded' | 'failed' | 'checking'", required: true, description: 'The verdict, HealthCard’s states without off. checking spins the mark and makes the Check button busy; the rows stay where they are, so the last answer is still readable while the next one is on its way.' },
  { name: 'message', type: 'string', required: true, description: 'The verdict in one sentence. Translated.' },
  { name: 'note', type: 'string', description: 'The quiet last line of the verdict: when the MCP servers were last checked, or that they have not been yet.' },
  { name: 'log', type: 'string', description: 'The running output of an install, while one runs. Absent while idle: a pane that outlived its install would be the stalest thing on the sheet.' },
  { name: 'check', type: '{ label: string; onClick: () => void }', required: true, description: 'The button that runs the check again, beside the sentence it refreshes.' },
  { name: 'groups', type: 'StatusPanelGroup[]', required: true, description: 'What was checked, grouped: a heading and StatusPanelRow props with an id, each. Data, not elements: an empty group is not drawn.' },
  { name: 'portalTo', type: 'HTMLElement | null', fallback: 'document.body', description: 'Where to portal, as on ControlCenter. This page points it at its themed stage.' },
]

type Scenario = 'healthy' | 'degraded' | 'checking'

const ok = (id: string, label: string, detail?: string) => ({ id, label, status: { label: 'OK', tone: 'green' as const }, detail })

const SKILL_NAMES = ['magic-plan', 'magic-plan-change', 'magic-start', 'magic-continue', 'magic-commit', 'magic-pr', 'magic-auto-review', 'magic-review', 'magic-resolve', 'magic-done', 'magic-action']

/** The skills row: a summary, and each skill folded under it. `behind` are on an older release. */
const skillsRow = (behind: string[] = []) => ({
  id: 'skills',
  label: 'Magic Slash',
  status: behind.length > 0 ? { label: 'Out of date', tone: 'orange' as const } : { label: 'Up to date', tone: 'green' as const },
  detail: behind.length > 0 ? `${behind.length} behind v0.130.0. Reinstall them to catch up.` : 'All 11 on v0.130.0.',
  action: behind.length > 0 ? { kind: 'fix' as const, label: 'Reinstall', onClick: noop } : undefined,
  itemsLabel: 'Skill by skill',
  items: SKILL_NAMES.map((name) => behind.includes(name)
    ? { id: name, label: name, status: { label: 'Out of date', tone: 'orange' as const }, detail: 'v0.128.4' }
    : { id: name, label: name, status: { label: 'Up to date', tone: 'green' as const }, detail: 'v0.130.0' }),
})

/** A machine where everything answers. */
const HEALTHY: StatusPanelGroup[] = [
  {
    id: 'prerequisites',
    label: 'Prerequisites',
    rows: [ok('claude', 'claude', 'v2.1.4'), ok('node', 'node', 'v22.11.0'), ok('git', 'git', 'v2.47.1'), ok('jq', 'jq', 'v1.7.1'), ok('gh', 'gh', 'v2.62.0')],
  },
  { id: 'gh', label: 'GitHub CLI', rows: [{ id: 'gh:auth', label: 'github.com', status: { label: 'Signed in', tone: 'green' }, detail: 'Signed in as octocat.' }] },
  {
    id: 'mcp',
    label: 'MCP servers',
    rows: [
      { id: 'atlassian', label: 'Atlassian', brand: 'atlassian', status: { label: 'Connected', tone: 'green' } },
      { id: 'github', label: 'GitHub', brand: 'github', status: { label: 'Connected', tone: 'green' } },
      { id: 'slack', label: 'Slack', brand: 'slack', status: { label: 'Via claude.ai', tone: 'green' }, detail: 'Your claude.ai connector, available in every session.' },
    ],
  },
  { id: 'skills', label: 'Skills', rows: [skillsRow()] },
  {
    id: 'quota',
    label: 'Claude plan',
    rows: [{
      id: 'quota',
      label: 'Claude',
      status: { label: 'OK', tone: 'green' },
      limits: [
        { label: 'Session (5h)', percent: 23, resets: 'resets in 2h14' },
        { label: 'Weekly (7d)', percent: 41, resets: 'resets in 3d' },
      ],
    }],
  },
]

export function StatusPanelEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  const [portal, setPortal] = useState<HTMLDivElement | null>(null)
  const [scenario, setScenario] = useState<Scenario | null>(null)
  const [checking, setChecking] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)

  const copy = (command: string) => {
    setCopied(command)
    setTimeout(() => setCopied(null), 1500)
  }

  /** The 0.128.4 machine: Atlassian to sign in to again, gh signed out, jq gone, GitHub never registered. */
  const degraded: StatusPanelGroup[] = [
    {
      id: 'prerequisites',
      label: 'Prerequisites',
      rows: [
        ok('claude', 'claude', 'v2.1.4'),
        { id: 'node', label: 'node', status: { label: 'Too old', tone: 'red' }, detail: 'v16.20.2, but v20 or later is required.', action: { kind: 'open', label: 'Get it', onOpen: noop } },
        ok('git', 'git', 'v2.47.1'),
        { id: 'jq', label: 'jq', status: { label: 'Missing', tone: 'red' }, detail: 'Not installed. The skills cannot run without it.', action: { kind: 'fix', label: 'Install', icon: Download, onClick: noop } },
        ok('gh', 'gh', 'v2.62.0'),
      ],
    },
    {
      id: 'gh',
      label: 'GitHub CLI',
      rows: [{
        id: 'gh:auth',
        label: 'github.com',
        status: { label: 'Signed out', tone: 'red' },
        detail: 'Not signed in. Run this in a terminal and follow the browser.',
        action: { kind: 'copy', command: 'gh auth login', copiedLabel: 'Copied', copied: copied === 'gh auth login', onCopy: copy },
      }],
    },
    {
      id: 'mcp',
      label: 'MCP servers',
      rows: [
        {
          id: 'atlassian',
          label: 'Atlassian',
          brand: 'atlassian',
          status: { label: 'Sign-in needed', tone: 'red' },
          detail: 'Paste this into an agent, pick the server and follow the browser.',
          action: { kind: 'copy', command: '/mcp', copiedLabel: 'Copied', copied: copied === '/mcp', onCopy: copy },
        },
        {
          id: 'github',
          label: 'GitHub',
          brand: 'github',
          status: { label: 'Not registered', tone: 'red' },
          detail: 'Not registered, so the skills cannot use its tools.',
          action: { kind: 'fix', label: 'Register', onClick: noop },
        },
      ],
    },
    { id: 'skills', label: 'Skills', rows: [skillsRow(['magic-start', 'magic-pr'])] },
    // Red, and still not among the 5: nothing on this machine repairs a quota, so the
    // badge and the verdict leave it out.
    {
      id: 'quota',
      label: 'Claude plan',
      rows: [{
        id: 'quota',
        label: 'Claude',
        status: { label: 'Almost out', tone: 'red' },
        limits: [
          { label: 'Session (5h)', percent: 91, resets: 'resets in 47m' },
          { label: 'Weekly (7d)', percent: 68, resets: 'resets in 2d' },
        ],
      }],
    },
  ]

  const state = checking || scenario === 'checking' ? 'checking' : scenario === 'degraded' ? 'degraded' : 'healthy'
  const message = state === 'checking'
    ? 'Checking the tools, the MCP servers and the skills…'
    : state === 'degraded'
      ? '5 things need your attention.'
      : 'Everything the skills need is in place.'

  const check = () => {
    setChecking(true)
    setTimeout(() => setChecking(false), 1500)
  }

  const button = (id: Scenario, label: string) => (
    <button
      type="button"
      onClick={() => setScenario(id)}
      className="rounded-lg bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-strong"
    >
      {label}
    </button>
  )

  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="StatusPanel" uses={usesOf('statuspanel')} onOpen={onOpen}>
        Is this machine ready for the skills? The sheet the title bar’s status button pulls
        down: a verdict, a way to ask again beside it, and under them everything that was
        checked, grouped, each with its repair.
      </EntryHeader>

      <EntrySection
        title="Made of what is already here"
        note="The sheet is ControlCenter, so it blurs the window, closes on Escape and on a click off its controls, and pops its rows in turn. The verdict is HealthCard, with the installer’s log in it while one runs. The groups are ControlCenterGroup on the cards track, and every row is a StatusPanelRow, whose repair is RepairList’s control. Nothing on this sheet is drawn for it alone. Pull it down in each state, and press Check."
      >
        <Stage theme={theme}>
          <div ref={setPortal} />
          <div className="flex flex-wrap gap-2">
            {button('healthy', 'Healthy')}
            {button('degraded', 'Something to fix')}
            {button('checking', 'Checking')}
          </div>
          <StatusPanel
            open={scenario !== null}
            onClose={() => setScenario(null)}
            title="Magic Slash status"
            state={state}
            message={message}
            note={state === 'checking' ? undefined : 'MCP servers checked at 09:42.'}
            check={{ label: 'Check', onClick: check }}
            groups={scenario === 'degraded' ? degraded : HEALTHY}
            portalTo={portal}
          />
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { StatusPanel, TITLE_BAR_HEIGHT } from '@ds/desktop'

<StatusPanel
  open={open}
  onClose={close}
  top={TITLE_BAR_HEIGHT}
  title={t('statusPanel.title')}
  state={checking ? 'checking' : model.verdict}
  message={message}
  note={checkedAt}
  log={installing ? log : undefined}
  check={{ label: t('statusPanel.check'), onClick: check }}
  groups={groups}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
