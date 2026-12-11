'use client'

import { useState } from 'react'
import { StatusPanelRow } from '@ds/desktop'
import { Download } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  {
    name: 'label',
    type: 'string',
    required: true,
    description: 'What is checked: jq, GitHub, github.com. A name, usually not translated.',
  },
  {
    name: 'status',
    type: '{ label: string; tone: StatusTone }',
    required: true,
    description:
      'The state, as a Status pill. The word is the caller’s, translated; the tone is the reading: green for fine, red for a fault, orange for something that may well work but is not what the skills expect.',
  },
  {
    name: 'detail',
    type: 'string',
    description: 'The line under the name: a version when all is well, the fault when it is not. Translated.',
  },
  {
    name: 'action',
    type: 'RepairAction',
    description:
      'The one thing to do about it, drawn by RepairList’s own control: fix, copy or open. Absent on a row with nothing to fix. A row has no business deciding how loud a repair button is.',
  },
  {
    name: 'limits',
    type: '{ label: string; percent: number; resets?: string }[]',
    description:
      'Gauges under the line, one RateLimitBar each, at its own thresholds: the Claude plan quota’s 5h and 7d. They run the full width of the row, below the name and the action. Every word translated, the countdown built by the caller.',
  },
  {
    name: 'brand',
    type: "'github' | 'atlassian' | 'slack'",
    description:
      'The product’s logo before the name, on the plate ToolMark gives the same servers in the chat. A name, not a glyph: the mark is chosen by the row.',
  },
  {
    name: 'items · itemsLabel',
    type: '{ id; label; status; detail? }[] · string',
    description:
      'The parts the row sums up, each with its own pill, behind a disclosure that starts closed: the skills and their versions. The summary answers the question, the list says which one. Open or closed is the row’s own state.',
  },
  {
    name: 'className',
    type: 'string',
    fallback: "''",
    description: 'Margins and width. Not the plate or the padding.',
  },
]

export function StatusPanelRowEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  const [copied, setCopied] = useState<string | null>(null)
  const [installing, setInstalling] = useState(false)

  const copy = (command: string) => {
    setCopied(command)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="StatusPanelRow" uses={usesOf('statuspanelrow')} onOpen={onOpen}>
        One thing the machine needs, and how it is doing: a name, its state as a pill, a line
        under it, and the repair at the end when there is one.
      </EntryHeader>

      <EntrySection
        title="The fine and the broken, side by side"
        note="RepairList is a list of faults, and its red bullet is the count. The status panel lists everything it checked, because “jq: OK” is the answer to the question a person opened it to ask. So the state gets a word and a colour of its own, and the line under the name says the version when all is well and the fault when it is not. Press the buttons."
      >
        <Stage theme={theme}>
          <div className="flex w-[400px] max-w-full flex-col gap-3">
            <Specimen label="fine: a version, nothing to do">
              <StatusPanelRow label="jq" status={{ label: 'OK', tone: 'green' }} detail="v1.7.1" />
            </Specimen>
            <Specimen label="missing, and the app can install it">
              <StatusPanelRow
                label="claude"
                status={{ label: 'Missing', tone: 'red' }}
                detail="Not installed. The skills cannot run without it."
                action={{
                  kind: 'fix',
                  label: installing ? 'Installing…' : 'Install',
                  icon: Download,
                  busy: installing,
                  onClick: () => {
                    setInstalling(true)
                    setTimeout(() => setInstalling(false), 2000)
                  },
                }}
              />
            </Specimen>
            <Specimen label="a command the app cannot run for you, to copy">
              <StatusPanelRow
                label="github.com"
                status={{ label: 'Signed out', tone: 'red' }}
                detail="Not signed in. Run this in a terminal and follow the browser."
                action={{ kind: 'copy', command: 'gh auth login', copiedLabel: 'Copied', copied: copied === 'gh auth login', onCopy: copy }}
              />
            </Specimen>
            <Specimen label="a page to open">
              <StatusPanelRow
                label="Atlassian"
                status={{ label: 'Sign-in needed', tone: 'red' }}
                detail="Your claude.ai connector is not signed in: connect it in your claude.ai settings."
                action={{ kind: 'open', label: 'Open claude.ai', onOpen: () => undefined }}
              />
            </Specimen>
            <Specimen label="orange: the user’s own entry, offered and never rewritten behind their back">
              <StatusPanelRow
                label="GitHub"
                status={{ label: 'Configured differently', tone: 'orange' }}
                detail="Registered at another address. Migrate it to the one the skills expect."
                action={{ kind: 'fix', label: 'Migrate', onClick: () => undefined }}
              />
            </Specimen>
          </div>
        </Stage>
      </EntrySection>

      <EntrySection
        title="A brand, and parts folded under a row"
        note="The MCP servers wear their logo. The skills row sums up eleven skills; the disclosure under it, closed by default, lists each one with its version and its own pill."
      >
        <Stage theme={theme}>
          <div className="flex w-[400px] max-w-full flex-col gap-3">
            <Specimen label="an MCP server, with its logo">
              <StatusPanelRow label="Slack" brand="slack" status={{ label: 'Connected', tone: 'green' }} />
            </Specimen>
            <Specimen label="the skills: two behind the app, folded">
              <StatusPanelRow
                label="Magic Slash"
                status={{ label: 'Out of date', tone: 'orange' }}
                detail="2 behind v0.130.0. Reinstall them to catch up."
                action={{ kind: 'fix', label: 'Reinstall', onClick: () => undefined }}
                itemsLabel="Skill by skill"
                items={[
                  { id: 'magic-start', label: 'magic-start', status: { label: 'Out of date', tone: 'orange' }, detail: 'v0.128.4' },
                  { id: 'magic-commit', label: 'magic-commit', status: { label: 'Up to date', tone: 'green' }, detail: 'v0.130.0' },
                  { id: 'magic-pr', label: 'magic-pr', status: { label: 'Out of date', tone: 'orange' }, detail: 'v0.128.4' },
                ]}
              />
            </Specimen>
          </div>
        </Stage>
      </EntrySection>

      <EntrySection
        title="A row that is a gauge"
        note="The Claude plan quota is a row like the others, with its limits drawn under it by RateLimitBar, the sidebar usage card’s own bars. The pill takes the worse of the two at the same thresholds: green below 65, orange from 65, red from 85. Before any agent has reported, the row says it does not know rather than drawing two empty bars."
      >
        <Stage theme={theme}>
          <div className="flex w-[400px] max-w-full flex-col gap-3">
            <Specimen label="fine: both limits, with their countdowns">
              <StatusPanelRow
                label="Claude"
                status={{ label: 'OK', tone: 'green' }}
                limits={[
                  { label: 'Session (5h)', percent: 23, resets: 'resets in 2h14' },
                  { label: 'Weekly (7d)', percent: 41, resets: 'resets in 3d' },
                ]}
              />
            </Specimen>
            <Specimen label="past the warning threshold, on the weekly limit">
              <StatusPanelRow
                label="Claude"
                status={{ label: 'Running low', tone: 'orange' }}
                limits={[
                  { label: 'Session (5h)', percent: 12, resets: 'resets in 4h02' },
                  { label: 'Weekly (7d)', percent: 72, resets: 'resets in 2d' },
                ]}
              />
            </Specimen>
            <Specimen label="unknown: no agent has run yet">
              <StatusPanelRow
                label="Claude"
                status={{ label: 'Unknown', tone: 'neutral' }}
                detail="No plan quota has been reported yet."
              />
            </Specimen>
          </div>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { StatusPanelRow } from '@ds/desktop'

<StatusPanelRow
  label="github.com"
  status={{ label: t('statusPanel.state.signedOut'), tone: 'red' }}
  detail={t('statusPanel.detail.ghSignedOut')}
  action={{ kind: 'copy', command: 'gh auth login', copiedLabel: t('common.copied'), copied, onCopy: copy }}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
