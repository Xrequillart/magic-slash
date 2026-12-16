'use client'

import { RunningScriptsCard, type RunningScriptsCardItem } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The heading: “Running commands”.' },
  { name: 'value', type: 'string', description: 'How many are running, at the far end. Absent once none is.' },
  { name: 'scripts', type: 'readonly RunningScriptsCardItem[]', required: true, description: 'RunningScripts’ items, plus status: the second line of a command with no address. Empty draws nothing.' },
  { name: 'className', type: 'string', description: 'Margins and placement, and the column’s band.' },
]

const noop = () => undefined
const base = { onOpen: noop, onOpenUrl: noop }
const stop = { label: 'Stop', title: 'Stop script', onStop: noop }
const url = (port: number) => ({ url: `http://localhost:${port}`, label: `localhost:${port}`, title: `Open localhost:${port}` })

const DEV: RunningScriptsCardItem = { ...base, id: 'dev', name: 'dev', state: 'running', status: 'Running', stop, urls: [url(5173)] }
const BUILD: RunningScriptsCardItem = { ...base, id: 'build', name: 'build', workspace: 'desktop', state: 'running', status: 'Running', stop }
const TEST: RunningScriptsCardItem = { ...base, id: 'test', name: 'test', state: 'error', status: 'Stopped on an error', stop: { ...stop, title: 'Remove from the list' } }

export function RunningScriptsCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="RunningScriptsCard" uses={usesOf('runningscriptscard')} onOpen={onOpen}>
        The commands running on the attached repositories, as a card of the coder’s column: a
        heading with how many run, then one line per command with its address.
      </EntryHeader>

      <EntrySection
        title="Purple is what is alive"
        note="The heading and rows are ChangesCard’s. A line opens the command’s terminal, and the address opens the browser. A command that stopped on an error turns red and can be removed."
      >
        <Stage theme={theme} className="grid gap-5 md:grid-cols-2">
          <Specimen label="an address, none, and an error">
            <RunningScriptsCard title="Running commands" value="2" scripts={[DEV, BUILD, TEST]} />
          </Specimen>
          <Specimen label="several addresses">
            <RunningScriptsCard title="Running commands" value="1" scripts={[{ ...DEV, urls: [url(3000), url(54321)] }]} />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { RunningScriptsCard } from '@ds/desktop'

<RunningScriptsCard {...useRunningScripts({ repoPath, agentId })} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
